-- Préférence de tournage : l'entreprise ne souhaite pas apparaître face caméra.
-- L'IA en tient compte pour les idées et la rédaction (aucune idée ne demande de se filmer).
alter table public.brand_profiles
  add column no_face_camera boolean not null default false;

comment on column public.brand_profiles.no_face_camera is
  'Vrai si la personne ne souhaite pas apparaître face caméra dans ses vidéos.';

grant update (no_face_camera) on public.brand_profiles to authenticated;
