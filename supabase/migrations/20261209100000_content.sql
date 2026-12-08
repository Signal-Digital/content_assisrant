-- =============================================================================
-- Migration 004 — Contenus : idées de publications et publications rédigées.
-- Les générateurs IA (Phase 5) écriront dans ces tables ; le tableau de bord
-- (Phase 4) les lit.
-- =============================================================================

create type public.content_format as enum
  ('post_image', 'carousel', 'reel', 'story', 'video_short', 'text_post', 'article');
create type public.idea_status as enum ('new', 'saved', 'used', 'archived');
create type public.post_status as enum ('draft', 'final', 'scheduled', 'published');

create table public.content_ideas (
  id                  uuid primary key default gen_random_uuid(),
  organization_id     uuid not null references public.organizations (id) on delete cascade,
  created_by          uuid references public.profiles (id) on delete set null default auth.uid(),
  title               text not null check (char_length(title) between 1 and 200),
  description         text check (char_length(description) <= 3000),
  platform            public.social_platform,
  format              public.content_format,
  objective           text check (char_length(objective) <= 60),
  hook                text check (char_length(hook) <= 500),
  creation_tip        text check (char_length(creation_tip) <= 2000),
  status              public.idea_status not null default 'new',
  is_favorite         boolean not null default false,
  generation_batch_id uuid,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz
);

create index content_ideas_org_created on public.content_ideas (organization_id, created_at desc)
  where deleted_at is null;

create table public.posts (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  created_by      uuid references public.profiles (id) on delete set null default auth.uid(),
  idea_id         uuid references public.content_ideas (id) on delete set null,
  platform        public.social_platform not null,
  format          public.content_format,
  title           text not null check (char_length(title) between 1 and 200),
  hook            text check (char_length(hook) <= 500),
  body            text check (char_length(body) <= 5000),
  cta             text check (char_length(cta) <= 300),
  hashtags        text[] not null default '{}' check (cardinality(hashtags) <= 40),
  status          public.post_status not null default 'draft',
  finalized_at    timestamptz,
  scheduled_for   timestamptz,
  published_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);

create index posts_org_updated on public.posts (organization_id, updated_at desc) where deleted_at is null;

create trigger content_ideas_set_updated_at before update on public.content_ideas
  for each row execute function public.set_updated_at();
create trigger posts_set_updated_at before update on public.posts
  for each row execute function public.set_updated_at();

-- Date de finalisation tenue à jour automatiquement.
create or replace function public.posts_track_finalized()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'final' and (tg_op = 'INSERT' or old.status is distinct from 'final') then
    new.finalized_at := now();
  elsif new.status = 'draft' then
    new.finalized_at := null;
  end if;
  return new;
end;
$$;

create trigger posts_finalized before insert or update of status on public.posts
  for each row execute function public.posts_track_finalized();

-- Une idée liée doit appartenir à la même entreprise que la publication.
create or replace function public.posts_check_idea_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.idea_id is not null and not exists (
    select 1 from public.content_ideas i where i.id = new.idea_id and i.organization_id = new.organization_id
  ) then
    raise exception 'Idée introuvable dans cette entreprise.' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger posts_idea_org before insert or update of idea_id, organization_id on public.posts
  for each row execute function public.posts_check_idea_org();

-- ---------------------------------------------------------------------------
-- Droits : les membres d'une entreprise active créent et modifient ses contenus.
-- Pas de suppression physique côté client (corbeille via deleted_at).
-- ---------------------------------------------------------------------------
revoke all on public.content_ideas, public.posts from anon, authenticated;
grant all on public.content_ideas, public.posts to service_role;
grant select on public.content_ideas, public.posts to authenticated;
grant insert (organization_id, title, description, platform, format, objective, hook, creation_tip,
              status, is_favorite, generation_batch_id)
  on public.content_ideas to authenticated;
grant update (title, description, platform, format, objective, hook, creation_tip, status, is_favorite, deleted_at)
  on public.content_ideas to authenticated;
grant insert (organization_id, idea_id, platform, format, title, hook, body, cta, hashtags, status)
  on public.posts to authenticated;
grant update (idea_id, platform, format, title, hook, body, cta, hashtags, status, deleted_at)
  on public.posts to authenticated;

revoke execute on function public.posts_track_finalized(), public.posts_check_idea_org()
  from public, anon, authenticated;

alter table public.content_ideas enable row level security;
alter table public.posts enable row level security;

create policy content_ideas_select on public.content_ideas for select to authenticated
  using (public.is_org_member(organization_id) or (select public.is_platform_admin()));
create policy content_ideas_insert on public.content_ideas for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_active(organization_id));
create policy content_ideas_update on public.content_ideas for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_active(organization_id))
  with check (public.is_org_member(organization_id) and public.is_org_active(organization_id));

create policy posts_select on public.posts for select to authenticated
  using (public.is_org_member(organization_id) or (select public.is_platform_admin()));
create policy posts_insert on public.posts for insert to authenticated
  with check (public.is_org_member(organization_id) and public.is_org_active(organization_id));
create policy posts_update on public.posts for update to authenticated
  using (public.is_org_member(organization_id) and public.is_org_active(organization_id))
  with check (public.is_org_member(organization_id) and public.is_org_active(organization_id));
