-- Phase 10 — RGPD : suppression de compte, registre des demandes, purge de la corbeille.

-- Les références « qui a fait quoi » sont déjà en « on delete set null » : supprimer un
-- compte ou une entreprise ne casse ni le journal ni l'historique des autres entreprises.

-- 1. Le grand livre reste en ajout seul ; seule exception : effacer l'auteur d'une
--    écriture quand son compte est supprimé (le montant et le motif ne changent jamais).
create or replace function public.credit_transactions_immutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.actor_id is null and old.actor_id is not null
     and (to_jsonb(new) - 'actor_id') = (to_jsonb(old) - 'actor_id') then
    return new;
  end if;
  raise exception 'Le grand livre des crédits est en ajout seul.' using errcode = '42501';
end;
$$;

-- 2. Registre des demandes RGPD (preuve de traitement), sans donnée personnelle en clair.
create table if not exists public.data_requests (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid references auth.users (id) on delete set null,
  organization_id uuid references public.organizations (id) on delete set null,
  type            text not null check (type in ('export', 'deletion')),
  status          text not null default 'completed' check (status in ('completed', 'failed')),
  email_hash      text,
  details         jsonb not null default '{}'::jsonb,
  created_at      timestamptz not null default now(),
  completed_at    timestamptz
);
create index if not exists data_requests_created on public.data_requests (created_at desc);
alter table public.data_requests enable row level security;
revoke all on public.data_requests from anon, authenticated;
grant all on public.data_requests to service_role;

-- 3. Corbeille : fichiers supprimés depuis plus de p_days jours (purge par le serveur,
--    qui efface d'abord les fichiers du stockage puis les lignes).
create or replace function public.media_purge_candidates(p_days int default 30, p_limit int default 200)
returns table (id uuid, organization_id uuid, bucket text, storage_path text, thumbnail_path text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.id, m.organization_id, m.bucket, m.storage_path, m.metadata ->> 'thumb_path'
  from public.media_assets m
  where m.deleted_at is not null
    and m.deleted_at < now() - make_interval(days => greatest(p_days, 1))
    -- un fichier encore utilisé par un visuel ou un montage actif est conservé
    and not exists (select 1 from public.photo_projects p
                    where (p.output_asset_id = m.id or p.source_asset_id = m.id)
                      and p.deleted_at is null)
    and not exists (select 1 from public.video_projects v
                    where v.output_asset_id = m.id)
  order by m.deleted_at
  limit least(greatest(p_limit, 1), 1000);
$$;
revoke all on function public.media_purge_candidates(int, int) from public, anon, authenticated;
grant execute on function public.media_purge_candidates(int, int) to service_role;

-- 4. Sécurité (conseiller Supabase) : fonction technique de Supabase, inutile depuis le
--    navigateur, non appelable par les visiteurs ni les clients.
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- 5. Espace utilisé (alerte dans l'administration, offre gratuite Supabase : 1 Go de
--    fichiers, 500 Mo de base). La ligne « database » donne la taille de la base.
create or replace function public.admin_storage_usage()
returns table (bucket text, files bigint, bytes bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select o.bucket_id::text, count(*), coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
  from storage.objects o
  group by o.bucket_id
  union all
  select 'database', 0, pg_database_size(current_database())
  order by 1;
$$;
revoke all on function public.admin_storage_usage() from public, anon, authenticated;
grant execute on function public.admin_storage_usage() to service_role;
