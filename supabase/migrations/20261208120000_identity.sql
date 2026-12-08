-- =============================================================================
-- Migration 001 — Identité : profils, entreprises (tenants), membres, audit.
-- Principe : RLS activé partout ; accès explicites (aucun accès par défaut).
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.platform_role as enum ('user', 'support', 'admin');
create type public.org_role as enum ('owner', 'admin', 'member');
create type public.org_status as enum ('active', 'suspended', 'pending_deletion', 'deleted');
create type public.access_mode as enum ('none', 'trial', 'subscription', 'included');

-- ---------------------------------------------------------------------------
-- Utilitaire : mise à jour automatique de updated_at
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Entreprises (tenants)
-- ---------------------------------------------------------------------------
create table public.organizations (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null check (char_length(btrim(name)) between 1 and 120),
  status             public.org_status not null default 'active',
  access_mode        public.access_mode not null default 'none',
  storage_used_bytes bigint not null default 0 check (storage_used_bytes >= 0),
  stripe_customer_id text unique,
  suspended_reason   text,
  created_by         uuid references auth.users (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  deleted_at         timestamptz
);

create trigger organizations_set_updated_at
  before update on public.organizations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Profils utilisateurs (1-1 avec auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id                      uuid primary key references auth.users (id) on delete cascade,
  full_name               text check (char_length(full_name) <= 120),
  platform_role           public.platform_role not null default 'user',
  status                  text not null default 'active' check (status in ('active', 'suspended')),
  default_organization_id uuid references public.organizations (id) on delete set null,
  locale                  text not null default 'fr' check (locale in ('fr')),
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Membres d'une entreprise
-- ---------------------------------------------------------------------------
create table public.organization_members (
  organization_id uuid not null references public.organizations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  role            public.org_role not null default 'member',
  created_at      timestamptz not null default now(),
  primary key (organization_id, user_id)
);

create index organization_members_user_id_idx on public.organization_members (user_id);

-- ---------------------------------------------------------------------------
-- Journal d'audit (actions sensibles, actions d'administration)
-- Écrit uniquement par le serveur ; jamais lisible depuis le navigateur.
-- ---------------------------------------------------------------------------
create table public.audit_logs (
  id              bigint generated always as identity primary key,
  actor_id        uuid references auth.users (id) on delete set null,
  actor_role      text,
  organization_id uuid references public.organizations (id) on delete set null,
  action          text not null,
  target_type     text,
  target_id       text,
  metadata        jsonb not null default '{}'::jsonb,
  ip_hash         text,
  user_agent      text,
  created_at      timestamptz not null default now()
);

create index audit_logs_org_created_idx on public.audit_logs (organization_id, created_at desc);
create index audit_logs_actor_created_idx on public.audit_logs (actor_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Fonctions d'aide aux règles RLS (SECURITY DEFINER pour éviter la récursion)
-- ---------------------------------------------------------------------------
create or replace function public.is_org_member(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    join public.profiles p on p.id = m.user_id
    where m.organization_id = org
      and m.user_id = (select auth.uid())
      and p.status = 'active'
  );
$$;

create or replace function public.has_org_role(org uuid, roles public.org_role[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.organization_members m
    join public.profiles p on p.id = m.user_id
    where m.organization_id = org
      and m.user_id = (select auth.uid())
      and m.role = any (roles)
      and p.status = 'active'
  );
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = (select auth.uid())
      and p.platform_role = 'admin'
      and p.status = 'active'
  );
$$;

-- ---------------------------------------------------------------------------
-- Création automatique du profil + de l'entreprise à l'inscription
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_org_id uuid;
  org_name   text;
begin
  org_name := left(coalesce(nullif(btrim(new.raw_user_meta_data ->> 'company_name'), ''), 'Mon entreprise'), 120);

  insert into public.profiles (id, full_name)
  values (new.id, left(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 120));

  insert into public.organizations (name, created_by)
  values (org_name, new.id)
  returning id into new_org_id;

  insert into public.organization_members (organization_id, user_id, role)
  values (new_org_id, new.id, 'owner');

  update public.profiles set default_organization_id = new_org_id where id = new.id;

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Droits d'accès (rien n'est accordé par défaut)
-- ---------------------------------------------------------------------------
revoke all on public.organizations, public.profiles, public.organization_members, public.audit_logs
  from anon, authenticated;

grant all on public.organizations, public.profiles, public.organization_members, public.audit_logs
  to service_role;

-- Lecture : filtrée ensuite par RLS
grant select on public.organizations, public.profiles, public.organization_members to authenticated;

-- Écriture : uniquement les colonnes modifiables par le client
grant update (name) on public.organizations to authenticated;
grant update (full_name, locale, default_organization_id) on public.profiles to authenticated;

revoke execute on function public.is_org_member(uuid), public.has_org_role(uuid, public.org_role[]),
  public.is_platform_admin(), public.handle_new_user(), public.set_updated_at()
  from public, anon;
revoke execute on function public.handle_new_user() from authenticated;
grant execute on function public.is_org_member(uuid), public.has_org_role(uuid, public.org_role[]),
  public.is_platform_admin()
  to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Règles RLS
-- ---------------------------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.organization_members enable row level security;
alter table public.audit_logs enable row level security;

-- Profils : chacun voit et modifie le sien ; l'admin plateforme voit tout.
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_platform_admin()));

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (
    id = (select auth.uid())
    and (default_organization_id is null or public.is_org_member(default_organization_id))
  );

-- Entreprises : visibles par leurs membres ; nom modifiable par owner/admin.
create policy organizations_select on public.organizations
  for select to authenticated
  using (public.is_org_member(id) or (select public.is_platform_admin()));

create policy organizations_update on public.organizations
  for update to authenticated
  using (public.has_org_role(id, array['owner', 'admin']::public.org_role[]))
  with check (public.has_org_role(id, array['owner', 'admin']::public.org_role[]));

-- Membres : visibles par les membres de la même entreprise.
create policy organization_members_select on public.organization_members
  for select to authenticated
  using (public.is_org_member(organization_id) or (select public.is_platform_admin()));

-- audit_logs : aucune règle pour authenticated/anon => aucun accès.
