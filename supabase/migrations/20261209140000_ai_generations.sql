-- =============================================================================
-- Migration 005 — Générateur IA : journal des générations, tarifs des modèles,
-- coûts provisoires des opérations.
--
-- Une « génération » = une demande d'un utilisateur (ex. « 5 idées »). La ligne est
-- créée AVANT l'appel au fournisseur avec une clé d'idempotence fournie par le
-- formulaire : un double clic retrouve la même ligne au lieu de payer deux fois.
-- Écriture réservée au serveur (service_role) ; lecture par les membres.
-- =============================================================================

create table public.ai_model_pricing (
  model                     text primary key check (char_length(model) between 1 and 80),
  provider                  text not null default 'anthropic',
  input_usd_per_mtok        numeric(10, 4) not null check (input_usd_per_mtok >= 0),
  output_usd_per_mtok       numeric(10, 4) not null check (output_usd_per_mtok >= 0),
  cache_read_usd_per_mtok   numeric(10, 4) not null check (cache_read_usd_per_mtok >= 0),
  cache_write_usd_per_mtok  numeric(10, 4) not null check (cache_write_usd_per_mtok >= 0),
  updated_at                timestamptz not null default now()
);

create trigger ai_model_pricing_set_updated_at before update on public.ai_model_pricing
  for each row execute function public.set_updated_at();

-- Tarifs publics Anthropic au 2026-12 (USD par million de jetons). Modifiables en admin.
insert into public.ai_model_pricing
  (model, input_usd_per_mtok, output_usd_per_mtok, cache_read_usd_per_mtok, cache_write_usd_per_mtok)
values
  ('claude-opus-5-5',   4.00, 20.00, 0.20, 5.00),
  ('claude-sonnet-5-5', 2.00, 10.00, 0.10, 2.50),
  ('claude-haiku-5-5',  0.10,  0.50, 0.01, 0.125)
on conflict (model) do nothing;

-- Coûts des opérations : VALEURS PROVISOIRES, à valider avec le client avant toute
-- mise en vente (Phase 8). Le modèle et ses réglages sont aussi des données.
insert into public.credit_operation_costs (operation_key, label, credits, provider, model, model_params)
values
  ('ideas.generate', 'Génération de 5 idées de publications', 2, 'anthropic', 'claude-opus-5-5',
   '{"effort": "medium", "max_tokens": 8000}'),
  ('post.generate', 'Rédaction d''une publication', 3, 'anthropic', 'claude-opus-5-5',
   '{"effort": "medium", "max_tokens": 8000}')
on conflict (operation_key) do nothing;

create table public.ai_generations (
  id                    uuid primary key default gen_random_uuid(),
  organization_id       uuid not null references public.organizations (id) on delete cascade,
  user_id               uuid references public.profiles (id) on delete set null,
  operation_key         text not null references public.credit_operation_costs (operation_key),
  idempotency_key       text not null check (char_length(idempotency_key) between 8 and 100),
  status                text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  reservation_id        uuid,
  request               jsonb not null default '{}'::jsonb,
  result                jsonb,
  prompt_version        text,
  provider              text,
  model                 text,
  input_tokens          integer,
  output_tokens         integer,
  cache_read_tokens     integer,
  cache_creation_tokens integer,
  cost_usd_estimated    numeric(10, 5),
  credits_charged       integer,
  latency_ms            integer,
  error_code            text check (char_length(error_code) <= 80),
  error_message         text check (char_length(error_message) <= 1000),
  created_at            timestamptz not null default now(),
  finished_at           timestamptz,
  unique (organization_id, idempotency_key)
);

create index ai_generations_user_created on public.ai_generations (user_id, created_at desc);
create index ai_generations_org_created on public.ai_generations (organization_id, created_at desc);

-- Accroches alternatives proposées par l'IA pour une publication.
alter table public.posts
  add column hook_options text[] not null default '{}' check (cardinality(hook_options) <= 10),
  add column generation_id uuid references public.ai_generations (id) on delete set null;

grant update (hook_options) on public.posts to authenticated;

-- Limitation de débit : nombre de générations récentes d'un utilisateur et d'une entreprise.
create or replace function public.ai_recent_generations(p_org uuid, p_user uuid)
returns table (user_last_minute integer, org_last_day integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    (select count(*)::integer from public.ai_generations
      where user_id = p_user and created_at > now() - interval '1 minute'),
    (select count(*)::integer from public.ai_generations
      where organization_id = p_org and created_at > now() - interval '1 day');
$$;

-- Droits
revoke all on public.ai_model_pricing, public.ai_generations from anon, authenticated;
grant all on public.ai_model_pricing, public.ai_generations to service_role;
grant select on public.ai_generations to authenticated;
grant select on public.ai_model_pricing to authenticated;

revoke execute on function public.ai_recent_generations(uuid, uuid) from public, anon, authenticated;
grant execute on function public.ai_recent_generations(uuid, uuid) to service_role;

alter table public.ai_model_pricing enable row level security;
alter table public.ai_generations enable row level security;

create policy ai_model_pricing_select on public.ai_model_pricing for select to authenticated
  using ((select public.is_platform_admin()));

create policy ai_generations_select on public.ai_generations for select to authenticated
  using (public.is_org_member(organization_id) or (select public.is_platform_admin()));
