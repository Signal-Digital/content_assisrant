-- =============================================================================
-- Migration 008 — Studio vidéo (montage dans le navigateur).
-- Les vidéos d'origine restent sur l'appareil du client : seule la vidéo finale
-- (MP4, 50 Mo au plus) et sa miniature sont stockées, dans le stockage privé « videos ».
-- video_projects : état du montage (clips, découpes, titres, logo, sous-titres).
-- Transcription automatique (sous-titres) facturée à la minute commencée.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- media_assets accepte désormais les vidéos (bucket « videos »).
-- ---------------------------------------------------------------------------
alter table public.media_assets
  drop constraint media_assets_bucket_check,
  drop constraint media_assets_mime_type_check,
  drop constraint media_assets_size_bytes_check,
  add column duration_seconds numeric(8, 3) check (duration_seconds > 0 and duration_seconds <= 600),
  add constraint media_assets_bucket_check check (bucket in ('photos', 'videos')),
  add constraint media_assets_file_check check (
    (bucket = 'photos' and kind = 'image' and mime_type in ('image/jpeg', 'image/png', 'image/webp')
       and size_bytes > 0 and size_bytes <= 15728640)
    or (bucket = 'videos' and kind = 'video' and mime_type = 'video/mp4'
       and size_bytes > 0 and size_bytes <= 52428800 and duration_seconds is not null)
  );

grant insert (bucket, duration_seconds) on public.media_assets to authenticated;

drop policy media_assets_insert on public.media_assets;
create policy media_assets_insert on public.media_assets for insert to authenticated
  with check (
    public.is_org_member(organization_id) and public.is_org_active(organization_id)
    and (
      (kind = 'image' and bucket = 'photos' and origin in ('upload', 'edit'))
      or (kind = 'video' and bucket = 'videos' and origin = 'edit')
    )
  );

-- ---------------------------------------------------------------------------
-- Projets vidéo
-- ---------------------------------------------------------------------------
create table public.video_projects (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null references public.organizations (id) on delete cascade,
  created_by       uuid references public.profiles (id) on delete set null default auth.uid(),
  output_asset_id  uuid references public.media_assets (id) on delete set null,
  title            text not null default 'Vidéo' check (char_length(title) between 1 and 120),
  aspect_ratio     text not null default '9:16' check (aspect_ratio in ('9:16', '1:1', '4:5', '16:9')),
  edit_state       jsonb not null default '{}'::jsonb check (pg_column_size(edit_state) <= 200000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz
);

create index video_projects_org_updated on public.video_projects (organization_id, updated_at desc) where deleted_at is null;

create trigger video_projects_set_updated_at before update on public.video_projects
  for each row execute function public.set_updated_at();

-- Le rendu enregistré doit être une vidéo de la même entreprise.
create or replace function public.video_project_check_output()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.output_asset_id is not null and not exists (
    select 1 from public.media_assets m
    where m.id = new.output_asset_id and m.organization_id = new.organization_id and m.kind = 'video'
  ) then
    raise exception 'Vidéo introuvable dans cette entreprise.' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger video_projects_check_output before insert or update of output_asset_id, organization_id
  on public.video_projects for each row execute function public.video_project_check_output();

revoke all on public.video_projects from anon, authenticated;
grant all on public.video_projects to service_role;
grant select on public.video_projects to authenticated;
grant insert (organization_id, output_asset_id, title, aspect_ratio, edit_state) on public.video_projects to authenticated;
grant update (output_asset_id, title, aspect_ratio, edit_state, deleted_at) on public.video_projects to authenticated;
revoke execute on function public.video_project_check_output() from public, anon, authenticated;

alter table public.video_projects enable row level security;

create policy video_projects_select on public.video_projects for select to authenticated
  using (public.is_org_member(organization_id) or (select public.is_platform_admin()));
create policy video_projects_insert on public.video_projects for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_active(organization_id));
create policy video_projects_update on public.video_projects for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_active(organization_id))
  with check (public.is_org_member(organization_id) and public.is_org_active(organization_id));

-- ---------------------------------------------------------------------------
-- Stockage privé « videos » : 50 Mo maximum (limite de la formule gratuite Supabase).
-- {organization_id}/{uuid}.mp4 et miniature {organization_id}/thumbs/{uuid}.jpg
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', false, 52428800, array['video/mp4', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy videos_objects_select on storage.objects
  for select to authenticated
  using (
    bucket_id = 'videos'
    and public.is_org_member(public.try_uuid((storage.foldername(name))[1]))
  );

create policy videos_objects_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'videos'
    and public.is_org_member(public.try_uuid((storage.foldername(name))[1]))
    and public.is_org_active(public.try_uuid((storage.foldername(name))[1]))
  );

create policy videos_objects_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'videos'
    and public.is_org_member(public.try_uuid((storage.foldername(name))[1]))
    and not exists (
      select 1 from public.media_assets m where m.bucket = 'videos' and m.storage_path = name and m.deleted_at is null
    )
  );

-- ---------------------------------------------------------------------------
-- Transcription (sous-titres automatiques) : facturée à la minute commencée.
-- ---------------------------------------------------------------------------
alter table public.ai_model_pricing
  add column usd_per_minute numeric(10, 5) not null default 0 check (usd_per_minute >= 0);

-- Tarif public fal.ai relevé en 2026-12 (ElevenLabs Scribe v2). Modifiable en admin.
insert into public.ai_model_pricing
  (model, provider, input_usd_per_mtok, output_usd_per_mtok, cache_read_usd_per_mtok,
   cache_write_usd_per_mtok, usd_per_minute)
values ('fal-ai/elevenlabs/speech-to-text', 'fal', 0, 0, 0, 0, 0.00800)
on conflict (model) do nothing;

-- VALEUR PROVISOIRE, à valider avec le client avant toute mise en vente (Phase 8).
insert into public.credit_operation_costs (operation_key, label, credits, provider, model, model_params)
values ('video.transcribe', 'Sous-titres automatiques (par minute de vidéo)', 1, 'fal',
        'fal-ai/elevenlabs/speech-to-text', '{"language_code": "fra"}')
on conflict (operation_key) do nothing;
