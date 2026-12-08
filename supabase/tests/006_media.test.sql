-- =============================================================================
-- Tests — médias et Studio photo.
-- =============================================================================
\set ON_ERROR_STOP on

create or replace function pg_temp.assert_true(cond boolean, label text) returns void
language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ÉCHEC : %', label; end if;
  raise notice 'OK : %', label;
end $$;

create or replace function pg_temp.assert_error(sql text, expected_state text, label text) returns void
language plpgsql as $$
declare st text;
begin
  begin
    execute sql;
  exception when others then
    get stacked diagnostics st = returned_sqlstate;
    if st = expected_state then
      raise notice 'OK (refusé) : %', label;
      return;
    end if;
    raise exception 'ÉCHEC : % (erreur % inattendue : %)', label, st, sqlerrm;
  end;
  raise exception 'ÉCHEC (aurait dû être refusé) : %', label;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('bbbbbbbb-0000-0000-0000-000000000001', 'jade.media@exemple.fr', '{"company_name":"Fleuriste Jade"}'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'karim.media@exemple.fr', '{"company_name":"Garage Karim"}');

create temp table ids as select
  (select id from public.organizations where created_by = 'bbbbbbbb-0000-0000-0000-000000000001') as org_j,
  (select id from public.organizations where created_by = 'bbbbbbbb-0000-0000-0000-000000000002') as org_k;
grant select on ids to authenticated;

-- Une photo chez Karim (pour tester l'étanchéité)
insert into public.media_assets (organization_id, created_by, storage_path, mime_type, size_bytes)
  select org_k, 'bbbbbbbb-0000-0000-0000-000000000002', org_k || '/secret.jpg', 'image/jpeg', 1000 from ids;
create temp table photo_k as select id from public.media_assets where storage_path like '%/secret.jpg';
grant select on photo_k to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub', 'bbbbbbbb-0000-0000-0000-000000000001', false);

insert into public.media_assets (organization_id, storage_path, original_filename, mime_type, size_bytes, width, height)
  select org_j, org_j || '/bouquet.jpg', 'bouquet.jpg', 'image/jpeg', 250000, 3000, 4000 from ids;
select pg_temp.assert_true((select count(*) from public.media_assets) = 1, 'Jade ne voit que ses photos');
select pg_temp.assert_true(
  (select created_by from public.media_assets) = 'bbbbbbbb-0000-0000-0000-000000000001',
  'l''auteur d''une photo est renseigné automatiquement');

insert into public.media_assets (organization_id, origin, storage_path, mime_type, size_bytes, parent_asset_id)
  select org_j, 'edit', org_j || '/visuel.jpg', 'image/jpeg', 120000,
    (select id from public.media_assets where storage_path like '%/bouquet.jpg') from ids;
insert into public.photo_projects (organization_id, source_asset_id, output_asset_id, aspect_ratio, edit_state)
  select org_j,
    (select id from public.media_assets where storage_path like '%/bouquet.jpg'),
    (select id from public.media_assets where storage_path like '%/visuel.jpg'),
    '4:5', '{"crop":{"zoom":1.2}}' from ids;
select pg_temp.assert_true((select count(*) from public.photo_projects) = 1, 'Jade enregistre un projet de visuel');

select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, storage_path, mime_type, size_bytes)
    select org_j, org_k || '/vol.jpg', 'image/jpeg', 10 from ids$$,
  '23514', 'un fichier doit être rangé dans le dossier de son entreprise');
select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, storage_path, mime_type, size_bytes)
    select org_k, org_k || '/intrusion.jpg', 'image/jpeg', 10 from ids$$,
  '42501', 'Jade ne peut pas ajouter de photo chez Karim');
select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, origin, storage_path, mime_type, size_bytes)
    select org_j, 'ai', org_j || '/faux-ia.jpg', 'image/jpeg', 10 from ids$$,
  '42501', 'seul le serveur crée des images IA');
select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, storage_path, mime_type, size_bytes, ai_generated)
    select org_j, org_j || '/x.jpg', 'image/jpeg', 10, true from ids$$,
  '42501', 'le marquage « généré par IA » ne peut pas être falsifié');
select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, storage_path, mime_type, size_bytes)
    select org_j, org_j || '/virus.exe', 'application/octet-stream', 10 from ids$$,
  '23514', 'seuls les formats d''image autorisés sont acceptés');
select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, origin, storage_path, mime_type, size_bytes, parent_asset_id)
    select org_j, 'edit', org_j || '/copie.jpg', 'image/jpeg', 10, (select id from photo_k) from ids$$,
  '23503', 'Jade ne peut pas dériver un visuel d''une photo de Karim');
select pg_temp.assert_error(
  $$insert into public.photo_projects (organization_id, source_asset_id, aspect_ratio)
    select org_j, (select id from photo_k), '1:1' from ids$$,
  '23503', 'Jade ne peut pas ouvrir une photo de Karim dans le studio');
select pg_temp.assert_error(
  $$delete from public.media_assets$$, '42501', 'aucune suppression définitive côté client');

update public.media_assets set deleted_at = now() where organization_id = (select org_k from ids);
reset role;
select pg_temp.assert_true(
  (select deleted_at is null from public.media_assets where id = (select id from photo_k)),
  'Jade ne peut pas supprimer une photo de Karim');

\echo 'Tous les tests des médias sont passés.'
