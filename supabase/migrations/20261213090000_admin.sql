-- =============================================================================
-- Migration 010 — Administration de la plateforme.
--
--   * Droits d'administrateur seulement avec la double authentification (aal2),
--     y compris dans les règles RLS.
--   * Ajustement de crédits (positif ou négatif) tracé et motivé.
--   * Statistiques : revenu mensuel récurrent, clients, coûts IA, marge estimée.
--   Toutes les fonctions ci-dessous sont réservées au serveur (service_role) :
--   l'application vérifie le rôle et la double authentification avant de les appeler.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Administrateur = rôle admin + compte actif + session en double authentification
-- ---------------------------------------------------------------------------
create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt()) ->> 'aal', '') = 'aal2'
     and exists (
       select 1
       from public.profiles p
       where p.id = (select auth.uid())
         and p.platform_role = 'admin'
         and p.status = 'active'
     );
$$;

-- Taux de conversion indicatif pour estimer la marge (coûts IA facturés en dollars).
insert into public.platform_settings (key, value, description) values
  ('usd_to_eur_rate', '0.86'::jsonb, 'Taux indicatif dollar → euro pour estimer la marge (à ajuster).')
on conflict (key) do nothing;

-- ---------------------------------------------------------------------------
-- Ajustement de crédits par l'administration (motif obligatoire)
-- ---------------------------------------------------------------------------
create or replace function public.credits_adjust(
  p_org uuid,
  p_amount integer,
  p_actor uuid,
  p_reason text,
  p_idempotency_key text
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
  if p_amount is null or p_amount = 0 then
    raise exception 'Le nombre de crédits doit être différent de zéro.' using errcode = '22023';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Motif obligatoire.' using errcode = '22023';
  end if;
  if p_idempotency_key is null then
    raise exception 'Clé d''idempotence obligatoire.' using errcode = '22023';
  end if;

  select balance into v_balance from public.credit_wallets where organization_id = p_org for update;
  if not found then
    raise exception 'Portefeuille introuvable.' using errcode = 'P0002';
  end if;

  select id into v_existing from public.credit_transactions
    where organization_id = p_org and type = 'adjustment' and idempotency_key = p_idempotency_key;
  if v_existing is not null then
    return v_existing;
  end if;

  if v_balance + p_amount < 0 then
    raise exception 'INSUFFICIENT_CREDITS' using errcode = 'P0001',
      detail = format('Solde %s, retrait %s', v_balance, -p_amount);
  end if;

  update public.credit_wallets set balance = balance + p_amount, updated_at = now()
    where organization_id = p_org returning balance into v_balance;
  insert into public.credit_transactions
    (organization_id, type, amount, credits, balance_after, idempotency_key, actor_id, reason)
  values (p_org, 'adjustment', p_amount, abs(p_amount), v_balance, p_idempotency_key, p_actor, left(btrim(p_reason), 500))
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Statistiques globales
-- ---------------------------------------------------------------------------
create or replace function public.admin_overview()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with live as (
    select s.organization_id, s.source, s.status, p.price_cents, p.billing_interval
    from public.subscriptions s join public.plans p on p.id = s.plan_id
    where s.status in ('trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused')
  ),
  gens as (
    select * from public.ai_generations where created_at >= now() - interval '30 days'
  )
  select jsonb_build_object(
    'mrr_cents', coalesce((select sum(case when billing_interval = 'year' then price_cents / 12 else price_cents end)
                           from live where source = 'stripe' and status in ('active', 'past_due', 'trialing')), 0),
    'paying_orgs', (select count(*) from live where source = 'stripe' and status in ('active', 'past_due', 'trialing')),
    'past_due_orgs', (select count(*) from live where source = 'stripe' and status in ('past_due', 'unpaid')),
    'manual_orgs', (select count(*) from live where source = 'manual'),
    'total_orgs', (select count(*) from public.organizations where status <> 'deleted'),
    'suspended_orgs', (select count(*) from public.organizations where status = 'suspended'),
    'signups_30d', (select count(*) from public.organizations where created_at >= now() - interval '30 days'),
    'active_orgs_30d', (select count(distinct organization_id) from gens where status = 'succeeded'),
    'generations_30d', (select count(*) from gens),
    'failed_30d', (select count(*) from gens where status = 'failed'),
    'ai_cost_usd_30d', coalesce((select sum(cost_usd_estimated) from gens), 0),
    'credits_consumed_30d', coalesce((select sum(credits) from public.credit_transactions
                                      where type = 'capture' and created_at >= now() - interval '30 days'), 0),
    'credits_outstanding', coalesce((select sum(balance) from public.credit_wallets), 0),
    'usd_to_eur_rate', coalesce((select (value #>> '{}')::numeric from public.platform_settings where key = 'usd_to_eur_rate'), 0.86)
  );
$$;

-- Coûts IA par fournisseur / modèle / opération depuis une date.
create or replace function public.admin_ai_costs(p_since timestamptz)
returns table (
  provider text, model text, operation_key text, calls bigint, failed bigint,
  cost_usd numeric, credits bigint, avg_latency_ms numeric
)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(g.provider, '—'), coalesce(g.model, '—'), g.operation_key,
         count(*), count(*) filter (where g.status = 'failed'),
         coalesce(sum(g.cost_usd_estimated), 0),
         coalesce(sum(g.credits_charged) filter (where g.status = 'succeeded'), 0),
         round(avg(g.latency_ms))
  from public.ai_generations g
  where g.created_at >= p_since
  group by 1, 2, 3
  order by 6 desc;
$$;

-- Liste des entreprises (recherche par nom ou e-mail d'un membre).
create or replace function public.admin_organizations(p_search text default null, p_limit integer default 50, p_offset integer default 0)
returns table (
  id uuid, name text, status public.org_status, access_mode public.access_mode, created_at timestamptz,
  owner_email text, members bigint, balance integer, plan_name text, subscription_status public.subscription_status,
  subscription_source public.subscription_source, ai_cost_usd_30d numeric, credits_used_30d bigint, total_count bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with filtered as (
    select o.* from public.organizations o
    where o.status <> 'deleted'
      and (p_search is null or btrim(p_search) = ''
           or o.name ilike '%' || btrim(p_search) || '%'
           or exists (select 1 from public.organization_members m join auth.users u on u.id = m.user_id
                      where m.organization_id = o.id and u.email ilike '%' || btrim(p_search) || '%'))
  )
  select o.id, o.name, o.status, o.access_mode, o.created_at,
    (select u.email from public.organization_members m join auth.users u on u.id = m.user_id
      where m.organization_id = o.id and m.role = 'owner' order by m.created_at limit 1)::text,
    (select count(*) from public.organization_members m where m.organization_id = o.id),
    coalesce(w.balance, 0),
    s.plan_name, s.status, s.source,
    coalesce((select sum(g.cost_usd_estimated) from public.ai_generations g
              where g.organization_id = o.id and g.created_at >= now() - interval '30 days'), 0),
    coalesce((select sum(t.credits) from public.credit_transactions t
              where t.organization_id = o.id and t.type = 'capture' and t.created_at >= now() - interval '30 days'), 0)::bigint,
    count(*) over ()
  from filtered o
  left join public.credit_wallets w on w.organization_id = o.id
  left join lateral (
    select p.name as plan_name, sub.status, sub.source from public.subscriptions sub join public.plans p on p.id = sub.plan_id
    where sub.organization_id = o.id
    order by (sub.status in ('trialing', 'active', 'past_due', 'unpaid', 'incomplete', 'paused')) desc, sub.updated_at desc
    limit 1
  ) s on true
  order by o.created_at desc
  limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0);
$$;

-- Membres d'une entreprise avec leur e-mail (lu dans auth.users).
create or replace function public.admin_organization_members(p_org uuid)
returns table (
  user_id uuid, email text, full_name text, role public.org_role, platform_role public.platform_role,
  status text, last_sign_in_at timestamptz, has_mfa boolean, joined_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, p.full_name, m.role, p.platform_role, p.status, u.last_sign_in_at,
         exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified'),
         m.created_at
  from public.organization_members m
  join public.profiles p on p.id = m.user_id
  join auth.users u on u.id = m.user_id
  where m.organization_id = p_org
  order by m.created_at;
$$;

-- Comptes ayant un rôle plateforme (administrateurs et support).
create or replace function public.admin_staff()
returns table (user_id uuid, email text, full_name text, platform_role public.platform_role, status text, has_mfa boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, u.email::text, p.full_name, p.platform_role, p.status,
         exists (select 1 from auth.mfa_factors f where f.user_id = u.id and f.status = 'verified')
  from public.profiles p join auth.users u on u.id = p.id
  where p.platform_role <> 'user'
  order by p.platform_role, u.email;
$$;

create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists ai_generations_created on public.ai_generations (created_at desc);

-- ---------------------------------------------------------------------------
-- Droits : serveur uniquement
-- ---------------------------------------------------------------------------
revoke execute on function
  public.credits_adjust(uuid, integer, uuid, text, text),
  public.admin_overview(),
  public.admin_ai_costs(timestamptz),
  public.admin_organizations(text, integer, integer),
  public.admin_organization_members(uuid),
  public.admin_staff()
  from public, anon, authenticated;
grant execute on function
  public.credits_adjust(uuid, integer, uuid, text, text),
  public.admin_overview(),
  public.admin_ai_costs(timestamptz),
  public.admin_organizations(text, integer, integer),
  public.admin_organization_members(uuid),
  public.admin_staff()
  to service_role;
