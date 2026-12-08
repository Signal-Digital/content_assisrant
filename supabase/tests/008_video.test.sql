-- =============================================================================
-- Tests — Studio vidéo.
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
  ('dddddddd-0000-0000-0000-000000000001', 'vera.video@exemple.fr', '{"company_name":"Salon Véra"}'),
  ('dddddddd-0000-0000-0000-000000000002', 'yann.video@exemple.fr', '{"company_name":"Garage Yann"}');
create temp table ids as select
  (select id from public.organizations where created_by = 'dddddddd-0000-0000-0000-000000000001') as org_v,
  (select id from public.organizations where created_by = 'dddddddd-0000-0000-0000-000000000002') as org_y;
grant select on ids to authenticated;

-- Une vidéo chez Yann (pour l'étanchéité)
insert into public.media_assets (organization_id, created_by, kind, origin, bucket, storage_path, mime_type, size_bytes, duration_seconds)
  select org_y, 'dddddddd-0000-0000-0000-000000000002', 'video', 'edit', 'videos', org_y || '/yann.mp4', 'video/mp4', 1000, 12 from ids;
create temp table video_y as select id from public.media_assets where storage_path like '%/yann.mp4';
grant select on video_y to authenticated;

select pg_temp.assert_true(
  (select credits = 1 and is_active from public.credit_operation_costs where operation_key = 'video.transcribe'),
  'la transcription coûte 1 crédit par minute');
select pg_temp.assert_true(
  (select usd_per_minute > 0 from public.ai_model_pricing where model = 'fal-ai/elevenlabs/speech-to-text'),
  'le tarif à la minute de la transcription est renseigné');

set role authenticated;
select set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-000000000001', false);

insert into public.media_assets (organization_id, kind, origin, bucket, storage_path, mime_type, size_bytes, width, height, duration_seconds)
  select org_v, 'video', 'edit', 'videos', org_v || '/montage.mp4', 'video/mp4', 30000000, 1080, 1920, 42.5 from ids;
select pg_temp.assert_true(
  (select count(*) = 1 from public.media_assets where storage_path like '%/montage.mp4'),
  'Véra enregistre sa vidéo finale');
insert into public.video_projects (organization_id, title, aspect_ratio, edit_state, output_asset_id)
  select org_v, 'Promo', '9:16', '{"clips": []}', (select id from public.media_assets where storage_path like '%/montage.mp4') from ids;
select pg_temp.assert_true((select count(*) = 1 from public.video_projects), 'Véra enregistre son projet vidéo');

select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, kind, origin, bucket, storage_path, mime_type, size_bytes, duration_seconds)
    select org_v, 'video', 'edit', 'videos', org_v || '/lourde.mp4', 'video/mp4', 60000000, 10 from ids$$,
  '23514', 'une vidéo de plus de 50 Mo est refusée');
select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, kind, origin, bucket, storage_path, mime_type, size_bytes, duration_seconds)
    select org_v, 'video', 'edit', 'photos', org_v || '/mauvais.mp4', 'video/mp4', 1000, 10 from ids$$,
  '42501', 'une vidéo ne peut pas être rangée avec les photos');
select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, kind, origin, bucket, storage_path, mime_type, size_bytes, duration_seconds)
    select org_v, 'video', 'ai', 'videos', org_v || '/ia.mp4', 'video/mp4', 1000, 10 from ids$$,
  '42501', 'un client ne peut pas déclarer une vidéo « IA »');
select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, kind, origin, bucket, storage_path, mime_type, size_bytes)
    select org_v, 'video', 'edit', 'videos', org_v || '/sansduree.mp4', 'video/mp4', 1000 from ids$$,
  '23514', 'la durée d''une vidéo est obligatoire');
select pg_temp.assert_error(
  $$insert into public.video_projects (organization_id, title, output_asset_id)
    select org_v, 'Vol', (select id from video_y) from ids$$,
  '23503', 'Véra ne peut pas rattacher une vidéo de Yann à son projet');
select pg_temp.assert_error(
  $$insert into public.video_projects (organization_id, title) select org_y, 'Intrus' from ids$$,
  '42501', 'Véra ne peut pas créer de projet chez Yann');
select pg_temp.assert_error(
  $$delete from public.video_projects$$, '42501', 'aucune suppression définitive côté client');
select pg_temp.assert_true(
  (select count(*) = 0 from public.media_assets where id = (select id from video_y)),
  'Véra ne voit pas les vidéos de Yann');

select set_config('request.jwt.claim.sub', 'dddddddd-0000-0000-0000-000000000002', false);
select pg_temp.assert_true((select count(*) = 0 from public.video_projects), 'Yann ne voit pas les projets de Véra');
reset role;

\echo 'Tous les tests du Studio vidéo sont passés.'
