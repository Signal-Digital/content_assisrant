-- =============================================================================
-- Migration 003 — Offres, abonnements et crédits.
--
-- Principes :
--   * Aucun prix ni coût n'est écrit en dur : offres (plans) et coûts des
--     opérations (credit_operation_costs) sont des données, modifiables en admin.
--   * Le grand livre (credit_transactions) est en ajout seul ; le portefeuille
--     (credit_wallets) en est le solde courant.
--   * Seul le serveur (service_role) peut modifier les crédits, au travers des
--     fonctions credits_* ; les clients n'ont qu'un accès en lecture à leurs données.
--   * Convention : amount = variation du solde DISPONIBLE ; credits = nombre de
--     crédits concernés par l'opération (toujours positif).
--       reserve : amount = -coût, credits = coût  (balance -> reserved)
--       capture : amount = 0,     credits = coût  (consommation définitive)
--       release : amount = +coût, credits = coût  (remboursement)
--       grant_* / purchase / refund / adjustment / expiry : amount = ±n
-- =============================================================================

create type public.subscription_status as enum
  ('trialing', 'active', 'past_due', 'canceled', 'unpaid', 'incomplete', 'paused');
create type public.subscription_source as enum ('stripe', 'manual');
create type public.credit_tx_type as enum
  ('grant_subscription', 'grant_manual', 'purchase', 'reserve', 'capture', 'release',
   'refund', 'adjustment', 'expiry');

-- ---------------------------------------------------------------------------
-- Offres
-- ---------------------------------------------------------------------------
create table public.plans (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique check (code ~ '^[a-z0-9_-]{2,40}$'),
  name              text not null check (char_length(name) between 1 and 80),
  description       text check (char_length(description) <= 1000),
  price_cents       integer check (price_cents >= 0),
  currency          text not null default 'eur' check (currency ~ '^[a-z]{3}$'),
  billing_interval  text not null default 'month' check (billing_interval in ('month', 'year')),
  monthly_credits   integer not null default 0 check (monthly_credits >= 0),
  credit_rollover   text not null default 'reset' check (credit_rollover in ('reset', 'accumulate', 'capped')),
  rollover_cap      integer check (rollover_cap >= 0),
  limits            jsonb not null default '{}'::jsonb check (jsonb_typeof(limits) = 'object'),
  features          jsonb not null default '{}'::jsonb check (jsonb_typeof(features) = 'object'),
  stripe_product_id text,
  stripe_price_id   text,
  is_public         boolean not null default false,
  is_active         boolean not null default true,
  sort_order        integer not null default 0,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint plans_rollover_cap check (credit_rollover <> 'capped' or rollover_cap is not null)
);

create trigger plans_set_updated_at before update on public.plans
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Abonnements (une seule souscription « vivante » par entreprise)
-- ---------------------------------------------------------------------------
create table public.subscriptions (
  id                     uuid primary key default gen_random_uuid(),
  organization_id        uuid not null references public.organizations (id) on delete cascade,
  plan_id                uuid not null references public.plans (id),
  source                 public.subscription_source not null,
  status                 public.subscription_status not null,
  stripe_subscription_id text unique,
  current_period_start   timestamptz,
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  granted_by             uuid references public.profiles (id) on delete set null,
  notes                  text check (char_length(notes) <= 2000),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  constraint subscriptions_stripe_id check (source <> 'stripe' or stripe_subscription_id is not null)
);

create unique index subscriptions_one_live_per_org on public.subscriptions (organization_id)
  where status in ('trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused');

create trigger subscriptions_set_updated_at before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Coût de chaque opération IA (modifiable en admin)
-- ---------------------------------------------------------------------------
create table public.credit_operation_costs (
  operation_key text primary key check (operation_key ~ '^[a-z0-9_]+(\.[a-z0-9_]+)+$'),
  label         text not null check (char_length(label) between 1 and 120),
  credits       integer not null check (credits >= 0),
  provider      text,
  model         text,
  model_params  jsonb not null default '{}'::jsonb check (jsonb_typeof(model_params) = 'object'),
  is_active     boolean not null default true,
  updated_by    uuid references public.profiles (id) on delete set null,
  updated_at    timestamptz not null default now()
);

create trigger credit_operation_costs_set_updated_at before update on public.credit_operation_costs
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Portefeuille (solde courant) et grand livre
-- ---------------------------------------------------------------------------
create table public.credit_wallets (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  balance         integer not null default 0 check (balance >= 0),
  reserved        integer not null default 0 check (reserved >= 0),
  updated_at      timestamptz not null default now()
);

create table public.credit_transactions (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  type            public.credit_tx_type not null,
  amount          integer not null,
  credits         integer not null check (credits >= 0),
  balance_after   integer not null check (balance_after >= 0),
  operation_key   text references public.credit_operation_costs (operation_key),
  reservation_id  uuid,
  idempotency_key text check (char_length(idempotency_key) <= 200),
  stripe_invoice_id text,
  actor_id        uuid references public.profiles (id) on delete set null,
  reason          text check (char_length(reason) <= 500),
  created_at      timestamptz not null default now(),
  constraint credit_tx_reservation check (type not in ('reserve', 'capture', 'release') or reservation_id is not null),
  constraint credit_tx_adjustment_reason check (type not in ('adjustment', 'grant_manual') or reason is not null)
);

create unique index credit_tx_idempotency on public.credit_transactions (organization_id, type, idempotency_key)
  where idempotency_key is not null;
create unique index credit_tx_one_reserve on public.credit_transactions (reservation_id) where type = 'reserve';
create unique index credit_tx_one_settlement on public.credit_transactions (reservation_id)
  where type in ('capture', 'release');
create unique index credit_tx_stripe_invoice on public.credit_transactions (stripe_invoice_id)
  where stripe_invoice_id is not null;
create index credit_tx_org_created on public.credit_transactions (organization_id, created_at desc);

-- Grand livre en ajout seul : aucune modification possible, même par le serveur.
create or replace function public.credit_transactions_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'Le grand livre des crédits est en ajout seul.' using errcode = '42501';
end;
$$;

create trigger credit_transactions_no_update before update on public.credit_transactions
  for each row execute function public.credit_transactions_immutable();

-- Portefeuille créé avec chaque entreprise (et pour les entreprises existantes).
create or replace function public.handle_new_organization_wallet()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.credit_wallets (organization_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_organization_created_wallet
  after insert on public.organizations
  for each row execute function public.handle_new_organization_wallet();

insert into public.credit_wallets (organization_id) select id from public.organizations on conflict do nothing;

-- ---------------------------------------------------------------------------
-- Moteur de crédits (serveur uniquement)
-- ---------------------------------------------------------------------------

-- Attribution de crédits (abonnement, geste commercial, achat, remboursement).
create or replace function public.credits_grant(
  p_org uuid,
  p_amount integer,
  p_type public.credit_tx_type,
  p_idempotency_key text,
  p_actor uuid default null,
  p_reason text default null,
  p_stripe_invoice_id text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing uuid;
  v_balance integer;
  v_id uuid;
begin
  if p_type not in ('grant_subscription', 'grant_manual', 'purchase', 'refund') then
    raise exception 'Type d''attribution invalide : %', p_type using errcode = '22023';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'Le nombre de crédits attribués doit être positif.' using errcode = '22023';
  end if;
  if p_idempotency_key is null then
    raise exception 'Clé d''idempotence obligatoire.' using errcode = '22023';
  end if;

  select id into v_existing from public.credit_transactions
    where organization_id = p_org and type = p_type and idempotency_key = p_idempotency_key;
  if v_existing is not null then
    return v_existing;
  end if;

  update public.credit_wallets set balance = balance + p_amount, updated_at = now()
    where organization_id = p_org
    returning balance into v_balance;
  if not found then
    raise exception 'Portefeuille introuvable.' using errcode = 'P0002';
  end if;

  insert into public.credit_transactions
    (organization_id, type, amount, credits, balance_after, idempotency_key, actor_id, reason, stripe_invoice_id)
  values (p_org, p_type, p_amount, p_amount, v_balance, p_idempotency_key, p_actor, p_reason, p_stripe_invoice_id)
  returning id into v_id;
  return v_id;
end;
$$;

-- Réserve le coût d'une opération avant de l'exécuter. Renvoie l'identifiant de réservation.
-- Rejouer la même clé d'idempotence renvoie la même réservation (pas de double débit).
create or replace function public.credits_reserve(
  p_org uuid,
  p_operation_key text,
  p_idempotency_key text,
  p_quantity integer default 1,
  p_actor uuid default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_existing uuid;
  v_unit integer;
  v_cost integer;
  v_balance integer;
  v_reservation uuid := gen_random_uuid();
begin
  if p_idempotency_key is null then
    raise exception 'Clé d''idempotence obligatoire.' using errcode = '22023';
  end if;
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Quantité invalide.' using errcode = '22023';
  end if;

  select reservation_id into v_existing from public.credit_transactions
    where organization_id = p_org and type = 'reserve' and idempotency_key = p_idempotency_key;
  if v_existing is not null then
    return v_existing;
  end if;

  select credits into v_unit from public.credit_operation_costs
    where operation_key = p_operation_key and is_active;
  if v_unit is null then
    raise exception 'Opération inconnue ou désactivée : %', p_operation_key using errcode = 'P0002';
  end if;
  v_cost := v_unit * p_quantity;

  select balance into v_balance from public.credit_wallets where organization_id = p_org for update;
  if not found then
    raise exception 'Portefeuille introuvable.' using errcode = 'P0002';
  end if;
  if v_balance < v_cost then
    raise exception 'INSUFFICIENT_CREDITS' using errcode = 'P0001',
      detail = format('Solde %s, coût %s', v_balance, v_cost);
  end if;

  update public.credit_wallets
    set balance = balance - v_cost, reserved = reserved + v_cost, updated_at = now()
    where organization_id = p_org
    returning balance into v_balance;

  insert into public.credit_transactions
    (organization_id, type, amount, credits, balance_after, operation_key, reservation_id, idempotency_key, actor_id)
  values (p_org, 'reserve', -v_cost, v_cost, v_balance, p_operation_key, v_reservation, p_idempotency_key, p_actor);
  return v_reservation;
end;
$$;

-- Règle une réservation : capture (débit définitif) ou libération (remboursement). Idempotent.
create or replace function public.credits_settle(p_reservation uuid, p_capture boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.credit_transactions;
  v_balance integer;
begin
  select * into r from public.credit_transactions where reservation_id = p_reservation and type = 'reserve';
  if not found then
    raise exception 'Réservation introuvable.' using errcode = 'P0002';
  end if;

  -- Verrou du portefeuille, puis contrôle « déjà réglée » (évite les courses).
  perform 1 from public.credit_wallets where organization_id = r.organization_id for update;
  if exists (select 1 from public.credit_transactions
             where reservation_id = p_reservation and type in ('capture', 'release')) then
    return;
  end if;

  update public.credit_wallets
    set reserved = reserved - r.credits,
        balance = balance + case when p_capture then 0 else r.credits end,
        updated_at = now()
    where organization_id = r.organization_id
    returning balance into v_balance;

  insert into public.credit_transactions
    (organization_id, type, amount, credits, balance_after, operation_key, reservation_id, actor_id, reason)
  values (r.organization_id,
          case when p_capture then 'capture'::public.credit_tx_type else 'release'::public.credit_tx_type end,
          case when p_capture then 0 else r.credits end,
          r.credits, v_balance, r.operation_key, p_reservation, r.actor_id, p_reason);
end;
$$;

create or replace function public.credits_capture(p_reservation uuid)
returns void language sql security definer set search_path = ''
as $$ select public.credits_settle(p_reservation, true); $$;

create or replace function public.credits_release(p_reservation uuid, p_reason text default null)
returns void language sql security definer set search_path = ''
as $$ select public.credits_settle(p_reservation, false, p_reason); $$;

-- Tâche planifiée : libère les réservations restées en suspens (opération plantée).
create or replace function public.credits_expire_stale_reservations(p_older_than interval default interval '1 hour')
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  n integer := 0;
begin
  for v_id in
    select t.reservation_id from public.credit_transactions t
    where t.type = 'reserve' and t.created_at < now() - p_older_than
      and not exists (select 1 from public.credit_transactions s
                      where s.reservation_id = t.reservation_id and s.type in ('capture', 'release'))
  loop
    perform public.credits_settle(v_id, false, 'Réservation expirée');
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Droits : lecture seule pour les clients, écriture réservée au serveur.
-- ---------------------------------------------------------------------------
revoke all on public.plans, public.subscriptions, public.credit_operation_costs,
  public.credit_wallets, public.credit_transactions from anon, authenticated;
grant all on public.plans, public.subscriptions, public.credit_operation_costs, public.credit_wallets
  to service_role;
grant select, insert on public.credit_transactions to service_role;
grant select on public.plans, public.subscriptions, public.credit_operation_costs,
  public.credit_wallets, public.credit_transactions to authenticated;

revoke execute on function
  public.credits_grant(uuid, integer, public.credit_tx_type, text, uuid, text, text),
  public.credits_reserve(uuid, text, text, integer, uuid),
  public.credits_settle(uuid, boolean, text),
  public.credits_capture(uuid),
  public.credits_release(uuid, text),
  public.credits_expire_stale_reservations(interval),
  public.handle_new_organization_wallet(),
  public.credit_transactions_immutable()
  from public, anon, authenticated;
grant execute on function
  public.credits_grant(uuid, integer, public.credit_tx_type, text, uuid, text, text),
  public.credits_reserve(uuid, text, text, integer, uuid),
  public.credits_capture(uuid),
  public.credits_release(uuid, text),
  public.credits_expire_stale_reservations(interval)
  to service_role;

alter table public.plans enable row level security;
alter table public.subscriptions enable row level security;
alter table public.credit_operation_costs enable row level security;
alter table public.credit_wallets enable row level security;
alter table public.credit_transactions enable row level security;

create policy plans_select on public.plans for select to authenticated
  using ((is_active and is_public)
         or exists (select 1 from public.subscriptions s
                    where s.plan_id = plans.id and public.is_org_member(s.organization_id))
         or (select public.is_platform_admin()));

create policy subscriptions_select on public.subscriptions for select to authenticated
  using (public.is_org_member(organization_id) or (select public.is_platform_admin()));

create policy credit_operation_costs_select on public.credit_operation_costs for select to authenticated
  using (is_active or (select public.is_platform_admin()));

create policy credit_wallets_select on public.credit_wallets for select to authenticated
  using (public.is_org_member(organization_id) or (select public.is_platform_admin()));

create policy credit_transactions_select on public.credit_transactions for select to authenticated
  using (public.is_org_member(organization_id) or (select public.is_platform_admin()));
