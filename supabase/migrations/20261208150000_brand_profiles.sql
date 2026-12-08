-- =============================================================================
-- Migration 002 — Profil de marque (informations commerciales + identité visuelle)
-- et stockage privé des logos.
-- =============================================================================

create type public.social_platform as enum ('instagram', 'tiktok', 'linkedin');

-- Conversion sûre texte -> uuid (null si invalide), utilisée par les règles de stockage.
create or replace function public.try_uuid(value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return value::uuid;
exception when invalid_text_representation then
  return null;
end;
$$;

-- Vrai si l'entreprise est active (les entreprises suspendues passent en lecture seule).
create or replace function public.is_org_active(org uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.organizations o where o.id = org and o.status = 'active');
$$;

create table public.brand_profiles (
  organization_id         uuid primary key references public.organizations (id) on delete cascade,
  business_name           text check (char_length(business_name) <= 120),
  sector                  text check (char_length(sector) <= 120),
  location                text check (char_length(location) <= 120),
  description             text check (char_length(description) <= 2000),
  products_services       text check (char_length(products_services) <= 3000),
  target_audience         text check (char_length(target_audience) <= 2000),
  marketing_goals         text[] not null default '{}' check (cardinality(marketing_goals) <= 10),
  tone                    text check (char_length(tone) <= 60),
  tone_notes              text check (char_length(tone_notes) <= 1000),
  social_networks         public.social_platform[] not null default '{}',
  colors                  jsonb not null default '{}'::jsonb check (jsonb_typeof(colors) = 'object'),
  logo_path               text check (char_length(logo_path) <= 300),
  onboarding_completed_at timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  -- Le logo doit être rangé dans le dossier de SA propre entreprise.
  constraint brand_profiles_logo_in_own_folder
    check (logo_path is null or logo_path like organization_id::text || '/%')
);

create trigger brand_profiles_set_updated_at
  before update on public.brand_profiles
  for each row execute function public.set_updated_at();

-- Création automatique du profil de marque avec chaque entreprise.
create or replace function public.handle_new_organization()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.brand_profiles (organization_id, business_name)
  values (new.id, new.name)
  on conflict (organization_id) do nothing;
  return new;
end;
$$;

create trigger on_organization_created
  after insert on public.organizations
  for each row execute function public.handle_new_organization();

-- Droits
revoke all on public.brand_profiles from anon, authenticated;
grant all on public.brand_profiles to service_role;
grant select on public.brand_profiles to authenticated;
grant update (
  business_name, sector, location, description, products_services, target_audience,
  marketing_goals, tone, tone_notes, social_networks, colors, logo_path, onboarding_completed_at
) on public.brand_profiles to authenticated;

revoke execute on function public.try_uuid(text), public.is_org_active(uuid), public.handle_new_organization()
  from public, anon;
revoke execute on function public.handle_new_organization() from authenticated;
grant execute on function public.try_uuid(text), public.is_org_active(uuid) to authenticated, service_role;

alter table public.brand_profiles enable row level security;

create policy brand_profiles_select on public.brand_profiles
  for select to authenticated
  using (public.is_org_member(organization_id) or (select public.is_platform_admin()));

create policy brand_profiles_update on public.brand_profiles
  for update to authenticated
  using (
    public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[])
    and public.is_org_active(organization_id)
  )
  with check (
    public.has_org_role(organization_id, array['owner', 'admin']::public.org_role[])
    and public.is_org_active(organization_id)
  );

-- ---------------------------------------------------------------------------
-- Stockage : bucket privé « brand » (logos). Chemin imposé : {organization_id}/…
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand', 'brand', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy brand_objects_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'brand'
    and public.is_org_member(public.try_uuid((storage.foldername(name))[1]))
  );

create policy brand_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'brand'
    and public.has_org_role(public.try_uuid((storage.foldername(name))[1]), array['owner', 'admin']::public.org_role[])
    and public.is_org_active(public.try_uuid((storage.foldername(name))[1]))
  );

create policy brand_objects_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'brand'
    and public.has_org_role(public.try_uuid((storage.foldername(name))[1]), array['owner', 'admin']::public.org_role[])
  )
  with check (
    bucket_id = 'brand'
    and public.has_org_role(public.try_uuid((storage.foldername(name))[1]), array['owner', 'admin']::public.org_role[])
    and public.is_org_active(public.try_uuid((storage.foldername(name))[1]))
  );

create policy brand_objects_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'brand'
    and public.has_org_role(public.try_uuid((storage.foldername(name))[1]), array['owner', 'admin']::public.org_role[])
  );
