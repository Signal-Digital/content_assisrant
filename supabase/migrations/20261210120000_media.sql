-- =============================================================================
-- Migration 006 — Médias et Studio photo.
-- media_assets : tout fichier stocké (photo importée, visuel créé, image IA).
-- photo_projects : état d'édition d'un visuel, pour pouvoir le reprendre.
-- Stockage privé « photos », chemin imposé : {organization_id}/{uuid}.{ext}.
-- L'original importé n'est jamais modifié : chaque visuel est un nouveau fichier.
-- =============================================================================

create type public.media_kind as enum ('image', 'video', 'audio');
create type public.media_origin as enum ('upload', 'edit', 'ai');

create table public.media_assets (
  id                uuid primary key default gen_random_uuid(),
  organization_id   uuid not null references public.organizations (id) on delete cascade,
  created_by        uuid references public.profiles (id) on delete set null default auth.uid(),
  kind              public.media_kind not null default 'image',
  origin            public.media_origin not null default 'upload',
  bucket            text not null default 'photos' check (bucket in ('photos')),
  storage_path      text not null check (char_length(storage_path) between 10 and 300),
  original_filename text check (char_length(original_filename) <= 255),
  mime_type         text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes        bigint not null check (size_bytes > 0 and size_bytes <= 15728640),
  width             integer check (width between 1 and 20000),
  height            integer check (height between 1 and 20000),
  parent_asset_id   uuid references public.media_assets (id) on delete set null,
  ai_generated      boolean not null default false,
  metadata          jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  deleted_at        timestamptz,
  unique (bucket, storage_path),
  -- Le fichier doit être rangé dans le dossier de l'entreprise.
  constraint media_assets_path_in_org check (storage_path like organization_id::text || '/%')
);

create index media_assets_org_created on public.media_assets (organization_id, created_at desc) where deleted_at is null;

create table public.photo_projects (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  created_by       uuid references public.profiles (id) on delete set null default auth.uid(),
  source_asset_id  uuid not null references public.media_assets (id) on delete cascade,
  output_asset_id  uuid references public.media_assets (id) on delete set null,
  title            text not null default 'Visuel' check (char_length(title) between 1 and 120),
  aspect_ratio     text not null check (aspect_ratio in ('1:1', '4:5', '9:16', '1.91:1')),
  template_key     text check (char_length(template_key) <= 40),
  edit_state       jsonb not null default '{}'::jsonb check (pg_column_size(edit_state) <= 20000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);

create index photo_projects_org_updated on public.photo_projects (organization_id, updated_at desc) where deleted_at is null;

create trigger photo_projects_set_updated_at before update on public.photo_projects
  for each row execute function public.set_updated_at();

-- Les fichiers liés (parent, source, rendu) doivent appartenir à la même entreprise.
create or replace function public.media_check_same_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'media_assets' then
    if new.parent_asset_id is not null and not exists (
      select 1 from public.media_assets m where m.id = new.parent_asset_id and m.organization_id = new.organization_id
    ) then
      raise exception 'Fichier d''origine introuvable dans cette entreprise.' using errcode = '23503';
    end if;
  else
    if not exists (
      select 1 from public.media_assets m where m.id = new.source_asset_id and m.organization_id = new.organization_id
    ) or (new.output_asset_id is not null and not exists (
      select 1 from public.media_assets m where m.id = new.output_asset_id and m.organization_id = new.organization_id
    )) then
      raise exception 'Fichier introuvable dans cette entreprise.' using errcode = '23503';
    end if;
  end if;
  return new;
end;
$$;

create trigger media_assets_same_org before insert or update of parent_asset_id, organization_id on public.media_assets
  for each row execute function public.media_check_same_org();
create trigger photo_projects_same_org before insert or update of source_asset_id, output_asset_id, organization_id
  on public.photo_projects for each row execute function public.media_check_same_org();

-- ---------------------------------------------------------------------------
-- Droits : les membres d'une entreprise active importent et éditent.
-- Les images IA (origin = 'ai', ai_generated) sont créées par le serveur uniquement.
-- ---------------------------------------------------------------------------
revoke all on public.media_assets, public.photo_projects from anon, authenticated;
grant all on public.media_assets, public.photo_projects to service_role;
grant select on public.media_assets, public.photo_projects to authenticated;
grant insert (organization_id, kind, origin, storage_path, original_filename, mime_type, size_bytes, width, height,
              parent_asset_id, metadata)
  on public.media_assets to authenticated;
grant update (deleted_at, metadata) on public.media_assets to authenticated;
grant insert (organization_id, source_asset_id, output_asset_id, title, aspect_ratio, template_key, edit_state)
  on public.photo_projects to authenticated;
grant update (output_asset_id, title, aspect_ratio, template_key, edit_state, deleted_at)
  on public.photo_projects to authenticated;

revoke execute on function public.media_check_same_org() from public, anon, authenticated;

alter table public.media_assets enable row level security;
alter table public.photo_projects enable row level security;

create policy media_assets_select on public.media_assets for select to authenticated
  using (public.is_org_member(organization_id) or (select public.is_platform_admin()));
create policy media_assets_insert on public.media_assets for insert to authenticated
  with check (
    public.is_org_member(organization_id) and public.is_org_active(organization_id)
    and origin in ('upload', 'edit') and kind = 'image'
  );
create policy media_assets_update on public.media_assets for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_active(organization_id))
  with check (public.is_org_member(organization_id) and public.is_org_active(organization_id));

create policy photo_projects_select on public.photo_projects for select to authenticated
  using (public.is_org_member(organization_id) or (select public.is_platform_admin()));
create policy photo_projects_insert on public.photo_projects for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_active(organization_id));
create policy photo_projects_update on public.photo_projects for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_active(organization_id))
  with check (public.is_org_member(organization_id) and public.is_org_active(organization_id));

-- ---------------------------------------------------------------------------
-- Stockage privé « photos » (15 Mo maximum par fichier).
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 15728640, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy photos_objects_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'photos'
    and public.is_org_member(public.try_uuid((storage.foldername(name))[1]))
  );

create policy photos_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'photos'
    and public.is_org_member(public.try_uuid((storage.foldername(name))[1]))
    and public.is_org_active(public.try_uuid((storage.foldername(name))[1]))
  );

-- Suppression d'un fichier envoyé mais non enregistré (échec en cours d'import).
create policy photos_objects_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'photos'
    and public.is_org_member(public.try_uuid((storage.foldername(name))[1]))
    and not exists (
      select 1 from public.media_assets m where m.bucket = 'photos' and m.storage_path = name and m.deleted_at is null
    )
  );
