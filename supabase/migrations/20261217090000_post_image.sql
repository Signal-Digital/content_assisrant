-- Image d'illustration d'une publication, créée par l'IA à la demande (case « Créer aussi une image »).
-- image_prompt : description de l'image rédigée par l'IA en même temps que le texte.
-- image_asset_id : image enregistrée dans la médiathèque (marquée « générée par IA »).
-- Ces deux colonnes ne sont écrites que par le serveur, après vérification de l'entreprise :
-- aucun droit d'écriture n'est accordé aux utilisateurs.
alter table public.posts
  add column image_prompt text check (image_prompt is null or char_length(image_prompt) <= 1000),
  add column image_asset_id uuid references public.media_assets (id) on delete set null;

comment on column public.posts.image_prompt is
  'Description de l''image d''illustration proposée par l''IA avec le texte.';
comment on column public.posts.image_asset_id is
  'Image d''illustration créée par l''IA pour cette publication (médiathèque).';

create index posts_image_asset on public.posts (image_asset_id) where image_asset_id is not null;

-- Garde-fou : l'image doit appartenir à la même entreprise que la publication.
create or replace function public.posts_check_image_org()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.image_asset_id is not null and not exists (
    select 1 from public.media_assets m
    where m.id = new.image_asset_id and m.organization_id = new.organization_id
  ) then
    raise exception 'image d''une autre entreprise' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger posts_image_org before insert or update of image_asset_id, organization_id on public.posts
  for each row execute function public.posts_check_image_org();

revoke execute on function public.posts_check_image_org() from public, anon, authenticated;
