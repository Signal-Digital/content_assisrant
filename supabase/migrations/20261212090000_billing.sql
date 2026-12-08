-- =============================================================================
-- Migration 009 — Abonnements Stripe, crédits mensuels, bonus d'inscription.
--
--   * platform_settings : réglages de la plateforme modifiables sans code
--     (ex. nombre de crédits offerts à l'inscription).
--   * Offres Essentiel / Pro / Business (prix et crédits = données, modifiables).
--   * stripe_events : chaque événement Stripe n'est traité qu'une fois.
--   * credits_grant_period : crédits du mois + règle de report de l'offre.
--   * Abonnements « accompagnement » (source manual) : attribués par l'admin,
--     crédits mensuels attribués par une tâche planifiée (pg_cron si disponible).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Réglages de la plateforme (serveur uniquement)
-- ---------------------------------------------------------------------------
create table public.platform_settings (
  key         text primary key check (key ~ '^[a-z0-9_]{2,60}$'),
  value       jsonb not null,
  description text check (char_length(description) <= 500),
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);

create trigger platform_settings_set_updated_at before update on public.platform_settings
  for each row execute function public.set_updated_at();

insert into public.platform_settings (key, value, description) values
  ('signup_bonus_credits', '30'::jsonb,
   'Crédits offerts une seule fois à chaque nouvelle entreprise (0 pour désactiver).');

revoke all on public.platform_settings from anon, authenticated;
grant all on public.platform_settings to service_role;
alter table public.platform_settings enable row level security;

-- ---------------------------------------------------------------------------
-- Offres (prix nets : franchise en base de TVA, art. 293 B du CGI)
-- Report « plafonné » : le solde ne dépasse jamais 2 mois de crédits de l'offre
-- au moment de la recharge (rollover_cap = plafond du solde après recharge).
-- ---------------------------------------------------------------------------
insert into public.plans
  (code, name, description, price_cents, currency, billing_interval, monthly_credits,
   credit_rollover, rollover_cap, features, is_public, is_active, sort_order)
values
  ('essentiel', 'Essentiel', 'Pour publier régulièrement sur un ou deux réseaux.',
   1900, 'eur', 'month', 150, 'capped', 300,
   '{"highlights": ["150 crédits par mois", "Idées, rédaction, studio photo et vidéo", "Crédits non utilisés reportés (jusqu''à 300)"]}',
   true, true, 10),
  ('pro', 'Pro', 'Pour une présence quotidienne avec des visuels et des vidéos.',
   3900, 'eur', 'month', 400, 'capped', 800,
   '{"highlights": ["400 crédits par mois", "Idées, rédaction, studio photo et vidéo", "Crédits non utilisés reportés (jusqu''à 800)"], "recommended": true}',
   true, true, 20),
  ('business', 'Business', 'Pour les équipes et les gros volumes de contenus.',
   7900, 'eur', 'month', 1000, 'capped', 2000,
   '{"highlights": ["1 000 crédits par mois", "Idées, rédaction, studio photo et vidéo", "Crédits non utilisés reportés (jusqu''à 2 000)"]}',
   true, true, 30),
  ('accompagnement', 'Accompagnement', 'Accès inclus dans une prestation d''accompagnement (sans paiement en ligne).',
   null, 'eur', 'month', 400, 'capped', 800, '{}', false, true, 100)
on conflict (code) do nothing;

-- Date du dernier événement Stripe appliqué : un événement plus ancien reçu en
-- retard (Stripe ne garantit pas l'ordre) n'écrase pas un état plus récent.
alter table public.subscriptions add column stripe_event_at timestamptz;

create unique index plans_stripe_product on public.plans (stripe_product_id) where stripe_product_id is not null;

-- ---------------------------------------------------------------------------
-- Événements Stripe reçus (idempotence des webhooks)
-- ---------------------------------------------------------------------------
create table public.stripe_events (
  id              text primary key check (id ~ '^evt_'),
  type            text not null,
  livemode        boolean not null default false,
  organization_id uuid references public.organizations (id) on delete set null,
  received_at     timestamptz not null default now(),
  processed_at    timestamptz,
  attempts        integer not null default 0,
  last_error      text check (char_length(last_error) <= 2000)
);

create index stripe_events_unprocessed on public.stripe_events (received_at) where processed_at is null;

revoke all on public.stripe_events from anon, authenticated;
grant all on public.stripe_events to service_role;
alter table public.stripe_events enable row level security;

-- ---------------------------------------------------------------------------
-- Crédits d'une période (abonnement Stripe payé ou accompagnement)
-- Applique la règle de report de l'offre AVANT d'ajouter les crédits du mois :
--   reset      : le solde restant expire ;
--   accumulate : tout est conservé ;
--   capped     : on conserve au plus (rollover_cap - crédits du mois).
-- Idempotent par clé (et par facture Stripe).
-- ---------------------------------------------------------------------------
create or replace function public.credits_grant_period(
  p_org uuid,
  p_plan uuid,
  p_idempotency_key text,
  p_stripe_invoice_id text default null,
  p_reason text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
  v_existing uuid;
  v_balance integer;
  v_keep integer;
  v_expire integer := 0;
  v_id uuid;
begin
  if p_idempotency_key is null then
    raise exception 'Clé d''idempotence obligatoire.' using errcode = '22023';
  end if;
  select * into v_plan from public.plans where id = p_plan;
  if not found then
    raise exception 'Offre introuvable.' using errcode = 'P0002';
  end if;

  select balance into v_balance from public.credit_wallets where organization_id = p_org for update;
  if not found then
    raise exception 'Portefeuille introuvable.' using errcode = 'P0002';
  end if;

  select id into v_existing from public.credit_transactions
    where organization_id = p_org and type = 'grant_subscription' and idempotency_key = p_idempotency_key;
  if v_existing is not null then
    return v_existing;
  end if;
  if p_stripe_invoice_id is not null then
    select id into v_existing from public.credit_transactions where stripe_invoice_id = p_stripe_invoice_id;
    if v_existing is not null then
      return v_existing;
    end if;
  end if;

  if v_plan.monthly_credits <= 0 then
    return null;
  end if;

  if v_plan.credit_rollover = 'reset' then
    v_expire := v_balance;
  elsif v_plan.credit_rollover = 'capped' then
    v_keep := greatest(coalesce(v_plan.rollover_cap, 0) - v_plan.monthly_credits, 0);
    v_expire := greatest(v_balance - v_keep, 0);
  end if;

  if v_expire > 0 then
    update public.credit_wallets set balance = balance - v_expire, updated_at = now()
      where organization_id = p_org returning balance into v_balance;
    insert into public.credit_transactions
      (organization_id, type, amount, credits, balance_after, idempotency_key, reason)
    values (p_org, 'expiry', -v_expire, v_expire, v_balance, 'expiry:' || p_idempotency_key,
            case when v_plan.credit_rollover = 'reset'
                 then 'Crédits non utilisés expirés (pas de report sur cette offre)'
                 else format('Report plafonné à %s crédits', v_plan.rollover_cap) end);
  end if;

  update public.credit_wallets set balance = balance + v_plan.monthly_credits, updated_at = now()
    where organization_id = p_org returning balance into v_balance;
  insert into public.credit_transactions
    (organization_id, type, amount, credits, balance_after, idempotency_key, stripe_invoice_id, reason)
  values (p_org, 'grant_subscription', v_plan.monthly_credits, v_plan.monthly_credits, v_balance,
          p_idempotency_key, p_stripe_invoice_id,
          coalesce(p_reason, format('Crédits du mois — offre %s', v_plan.name)))
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Mode d'accès de l'entreprise, déduit de son abonnement vivant
-- ---------------------------------------------------------------------------
create or replace function public.organization_refresh_access(p_org uuid)
returns public.access_mode
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_source public.subscription_source;
  v_mode public.access_mode;
begin
  select source into v_source from public.subscriptions
    where organization_id = p_org and status in ('trialing', 'active', 'past_due')
    order by created_at desc limit 1;
  if v_source = 'manual' then
    v_mode := 'included';
  elsif v_source = 'stripe' then
    v_mode := 'subscription';
  elsif exists (select 1 from public.subscriptions where organization_id = p_org) then
    v_mode := 'none';
  else
    select access_mode into v_mode from public.organizations where id = p_org;
  end if;
  update public.organizations set access_mode = v_mode where id = p_org and access_mode is distinct from v_mode;
  return v_mode;
end;
$$;

-- ---------------------------------------------------------------------------
-- Synchronisation d'un abonnement Stripe (appelée par le webhook)
-- Une seule souscription vivante par entreprise : un accompagnement en cours est
-- clôturé quand un abonnement payant démarre.
-- ---------------------------------------------------------------------------
create or replace function public.subscription_sync_stripe(
  p_org uuid,
  p_plan uuid,
  p_stripe_subscription_id text,
  p_status public.subscription_status,
  p_period_start timestamptz,
  p_period_end timestamptz,
  p_cancel_at_period_end boolean,
  p_event_at timestamptz default now()
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_live boolean := p_status in ('trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused');
begin
  perform 1 from public.organizations where id = p_org for update;
  if not found then
    raise exception 'Entreprise introuvable.' using errcode = 'P0002';
  end if;

  select id into v_id from public.subscriptions
    where stripe_subscription_id = p_stripe_subscription_id and organization_id = p_org
      and stripe_event_at > p_event_at;
  if v_id is not null then
    return v_id; -- événement périmé : ignoré
  end if;

  if v_live then
    update public.subscriptions set status = 'canceled', current_period_end = least(current_period_end, now()),
           notes = left(coalesce(notes || E'\n', '') || 'Remplacé par un abonnement payant.', 2000)
      where organization_id = p_org
        and coalesce(stripe_subscription_id, '') <> p_stripe_subscription_id
        and status in ('trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused');
  end if;

  insert into public.subscriptions
    (organization_id, plan_id, source, status, stripe_subscription_id,
     current_period_start, current_period_end, cancel_at_period_end, stripe_event_at)
  values (p_org, p_plan, 'stripe', p_status, p_stripe_subscription_id,
          p_period_start, p_period_end, coalesce(p_cancel_at_period_end, false), p_event_at)
  on conflict (stripe_subscription_id) do update
    set plan_id = excluded.plan_id,
        status = excluded.status,
        current_period_start = excluded.current_period_start,
        current_period_end = excluded.current_period_end,
        cancel_at_period_end = excluded.cancel_at_period_end,
        stripe_event_at = excluded.stripe_event_at
    where public.subscriptions.organization_id = p_org
  returning id into v_id;
  if v_id is null then
    raise exception 'Abonnement Stripe rattaché à une autre entreprise.' using errcode = '42501';
  end if;

  perform public.organization_refresh_access(p_org);
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Accès « accompagnement » (sans Stripe)
-- ---------------------------------------------------------------------------
create or replace function public.subscription_assign_manual(
  p_org uuid,
  p_plan_code text,
  p_actor uuid,
  p_notes text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan public.plans;
  v_id uuid;
  v_start timestamptz := now();
begin
  select * into v_plan from public.plans where code = p_plan_code and is_active;
  if not found then
    raise exception 'Offre inconnue ou désactivée : %', p_plan_code using errcode = 'P0002';
  end if;
  perform 1 from public.organizations where id = p_org for update;
  if not found then
    raise exception 'Entreprise introuvable.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.subscriptions where organization_id = p_org and source = 'stripe'
             and status in ('trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused')) then
    raise exception 'Cette entreprise a déjà un abonnement payant en cours.' using errcode = '23505';
  end if;

  update public.subscriptions set status = 'canceled', current_period_end = least(current_period_end, now())
    where organization_id = p_org and source = 'manual'
      and status in ('trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused');

  insert into public.subscriptions
    (organization_id, plan_id, source, status, current_period_start, current_period_end, granted_by, notes)
  values (p_org, v_plan.id, 'manual', 'active', v_start, v_start + interval '1 month', p_actor, p_notes)
  returning id into v_id;

  perform public.credits_grant_period(p_org, v_plan.id, 'manual:' || v_id || ':' || to_char(v_start, 'YYYYMMDDHH24MISS'));
  perform public.organization_refresh_access(p_org);
  return v_id;
end;
$$;

create or replace function public.subscription_end_manual(p_org uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.subscriptions set status = 'canceled', current_period_end = least(current_period_end, now())
    where organization_id = p_org and source = 'manual'
      and status in ('trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused');
  perform public.organization_refresh_access(p_org);
end;
$$;

-- Tâche planifiée : renouvelle les périodes échues des accompagnements et
-- attribue leurs crédits (une fois par période, même si la tâche est rejouée).
create or replace function public.credits_renew_manual_subscriptions()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.subscriptions;
  n integer := 0;
begin
  for s in
    select * from public.subscriptions
    where source = 'manual' and status = 'active' and current_period_end <= now()
    for update skip locked
  loop
    while s.current_period_end <= now() loop
      s.current_period_start := s.current_period_end;
      s.current_period_end := s.current_period_end + interval '1 month';
    end loop;
    update public.subscriptions
      set current_period_start = s.current_period_start, current_period_end = s.current_period_end
      where id = s.id;
    perform public.credits_grant_period(s.organization_id, s.plan_id,
      'manual:' || s.id || ':' || to_char(s.current_period_start, 'YYYYMMDDHH24MISS'));
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Bonus d'inscription : une seule fois par entreprise (clé d'idempotence).
-- Déclenché après la création du portefeuille (ordre alphabétique des triggers).
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_organization_bonus()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bonus integer;
begin
  select coalesce((value #>> '{}')::integer, 0) into v_bonus
    from public.platform_settings where key = 'signup_bonus_credits';
  if coalesce(v_bonus, 0) > 0 then
    perform public.credits_grant(new.id, v_bonus, 'grant_manual', 'signup_bonus', null,
                                 'Crédits offerts à l''inscription');
    update public.organizations set access_mode = 'trial' where id = new.id and access_mode = 'none';
  end if;
  return new;
end;
$$;

create trigger on_organization_signup_bonus
  after insert on public.organizations
  for each row execute function public.handle_new_organization_bonus();

-- ---------------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------------
revoke execute on function
  public.credits_grant_period(uuid, uuid, text, text, text),
  public.organization_refresh_access(uuid),
  public.subscription_sync_stripe(uuid, uuid, text, public.subscription_status, timestamptz, timestamptz, boolean, timestamptz),
  public.subscription_assign_manual(uuid, text, uuid, text),
  public.subscription_end_manual(uuid),
  public.credits_renew_manual_subscriptions(),
  public.handle_new_organization_bonus()
  from public, anon, authenticated;
grant execute on function
  public.credits_grant_period(uuid, uuid, text, text, text),
  public.organization_refresh_access(uuid),
  public.subscription_sync_stripe(uuid, uuid, text, public.subscription_status, timestamptz, timestamptz, boolean, timestamptz),
  public.subscription_assign_manual(uuid, text, uuid, text),
  public.subscription_end_manual(uuid),
  public.credits_renew_manual_subscriptions()
  to service_role;

-- ---------------------------------------------------------------------------
-- Tâches planifiées (Supabase : pg_cron). Ignoré là où l'extension n'existe pas
-- (Postgres de test local / CI).
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('brio-renew-manual-subscriptions', '17 * * * *',
                          'select public.credits_renew_manual_subscriptions()');
    perform cron.schedule('brio-expire-stale-reservations', '*/15 * * * *',
                          'select public.credits_expire_stale_reservations()');
  end if;
end;
$$;
