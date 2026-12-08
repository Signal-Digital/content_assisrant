-- =============================================================================
-- Tests — opérations d'image par IA.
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

select pg_temp.assert_true(
  (select count(*) from public.credit_operation_costs c
     join public.ai_model_pricing p on p.model = c.model
    where c.operation_key like 'image.%' and c.is_active and c.credits > 0
      and c.provider = 'fal' and p.usd_per_image > 0) = 4,
  'les 4 opérations d''image ont un coût en crédits et un tarif par image');
select pg_temp.assert_true(
  (select bool_and(usd_per_image = 0) from public.ai_model_pricing where provider = 'anthropic'),
  'les modèles de texte gardent un tarif par image nul');

insert into auth.users (id, email, raw_user_meta_data) values
  ('cccccccc-0000-0000-0000-000000000001', 'lea.img@exemple.fr', '{"company_name":"Fleuriste Léa"}');
create temp table ids as select
  (select id from public.organizations where created_by = 'cccccccc-0000-0000-0000-000000000001') as org_l;
grant select on ids to authenticated;

insert into public.media_assets (organization_id, created_by, kind, origin, storage_path, mime_type, size_bytes, width, height)
select org_l, 'cccccccc-0000-0000-0000-000000000001', 'image', 'upload', org_l || '/11111111-1111-1111-1111-111111111111.jpg', 'image/jpeg', 1000, 10, 10 from ids;

set role authenticated;
select set_config('request.jwt.claim.sub', 'cccccccc-0000-0000-0000-000000000001', false);

select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, kind, origin, storage_path, mime_type, size_bytes)
    select org_l, 'image', 'ai', org_l || '/22222222-2222-2222-2222-222222222222.jpg', 'image/jpeg', 1000 from ids$$,
  '42501', 'un client ne peut pas déclarer lui-même une image « IA »');
select pg_temp.assert_error(
  $$insert into public.media_assets (organization_id, kind, origin, storage_path, mime_type, size_bytes, generation_id)
    select org_l, 'image', 'upload', org_l || '/33333333-3333-3333-3333-333333333333.jpg', 'image/jpeg', 1000,
           gen_random_uuid() from ids$$,
  '42501', 'un client ne peut pas rattacher une génération IA à un fichier');
select pg_temp.assert_error(
  $$update public.media_assets set generation_id = null$$,
  '42501', 'un client ne peut pas modifier la génération IA d''un fichier');
select pg_temp.assert_error(
  $$update public.media_assets set ai_generated = false$$,
  '42501', 'un client ne peut pas effacer la mention « généré par IA »');
reset role;

\echo 'Tous les tests des opérations d''image sont passés.'
