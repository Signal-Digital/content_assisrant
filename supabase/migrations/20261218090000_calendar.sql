-- Calendrier éditorial.
-- 1. Objectif de rythme de l'entreprise (publications par semaine), affiché dans le calendrier
--    et le tableau de bord. Facultatif.
alter table public.brand_profiles
  add column posts_per_week smallint check (posts_per_week is null or posts_per_week between 1 and 14);

comment on column public.brand_profiles.posts_per_week is
  'Objectif de publications par semaine (calendrier éditorial), facultatif.';

grant update (posts_per_week) on public.brand_profiles to authenticated;

-- 2. Planifier une publication (date prévue) et la marquer comme publiée (date de publication).
--    Brio ne publie pas lui-même : la personne poste sur le réseau puis coche « Publiée ».
grant update (scheduled_for, published_at) on public.posts to authenticated;

create index posts_org_scheduled on public.posts (organization_id, scheduled_for)
  where deleted_at is null and scheduled_for is not null;
create index posts_org_published on public.posts (organization_id, published_at)
  where deleted_at is null and published_at is not null;
