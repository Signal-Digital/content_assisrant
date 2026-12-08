-- =============================================================================
-- Tests — profil de marque et stockage des logos.
-- =============================================================================
\set ON_ERROR_STOP on

create or replace function pg_temp.assert_true(cond boolean, label text) returns void
language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ÉCHEC : %', label; end if;
  raise notice 'OK : %', label;
end $$;

-- Vérifie qu'une requête échoue avec le code d'erreur attendu (42501 = droits, 23514 = contrainte).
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
  ('33333333-3333-3333-3333-333333333333', 'c@exemple.fr', '{"company_name":"Garage Carla"}'),
  ('44444444-4444-4444-4444-444444444444', 'd@exemple.fr', '{"company_name":"Fleuriste Denis"}'),
  ('55555555-5555-5555-5555-555555555555', 'e@exemple.fr', '{}');

create temp table ids as select
  (select id from public.organizations where created_by = '33333333-3333-3333-3333-333333333333') as org_c,
  (select id from public.organizations where created_by = '44444444-4444-4444-4444-444444444444') as org_d;
grant select on ids to authenticated;

select pg_temp.assert_true(
  (select business_name from public.brand_profiles where organization_id = (select org_c from ids)) = 'Garage Carla',
  'un profil de marque est créé avec l''entreprise');

-- Emma devient simple membre de l'entreprise de Carla
insert into public.organization_members (organization_id, user_id, role)
  select org_c, '55555555-5555-5555-5555-555555555555', 'member' from ids;

-- Un logo existant chez Denis (créé par le serveur)
insert into storage.objects (bucket_id, name) select 'brand', org_d || '/logo.png' from ids;

-- ---------------------------------------------------------------------------
-- Carla (propriétaire)
-- ---------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);

select pg_temp.assert_true((select count(*) from public.brand_profiles) = 1, 'Carla ne voit que son profil de marque');

update public.brand_profiles
   set sector = 'Garage automobile', marketing_goals = array['visibility', 'new_clients'],
       social_networks = array['instagram', 'linkedin']::public.social_platform[],
       colors = '{"primary":"#0b1f3a","accent":"#19b3a6"}'
 where organization_id = (select org_c from ids);
select pg_temp.assert_true(
  (select sector from public.brand_profiles) = 'Garage automobile', 'Carla peut compléter son profil');

update public.brand_profiles set sector = 'Piraté' where organization_id = (select org_d from ids);
reset role;
select pg_temp.assert_true(
  (select sector from public.brand_profiles where organization_id = (select org_d from ids)) is null,
  'Carla ne peut pas modifier le profil de Denis');
set role authenticated;

select pg_temp.assert_error(
  $q$update public.brand_profiles set logo_path = (select org_d from ids) || '/logo.png'
     where organization_id = (select org_c from ids)$q$,
  '23514', 'Carla ne peut pas pointer vers le logo d''une autre entreprise');
select pg_temp.assert_error(
  $q$update public.brand_profiles set organization_id = (select org_d from ids)$q$,
  '42501', 'Carla ne peut pas changer l''entreprise d''un profil');
select pg_temp.assert_error(
  $q$update public.brand_profiles set social_networks = array['facebook']::public.social_platform[]$q$,
  '22P02', 'un réseau non pris en charge est refusé');

-- Stockage
insert into storage.objects (bucket_id, name) select 'brand', org_c || '/logo.png' from ids;
select pg_temp.assert_true(
  (select count(*) from storage.objects where bucket_id = 'brand') = 1,
  'Carla peut déposer son logo et ne voit que le sien');
select pg_temp.assert_error(
  $q$insert into storage.objects (bucket_id, name) select 'brand', org_d || '/pirate.png' from ids$q$,
  '42501', 'Carla ne peut pas déposer dans le dossier de Denis');
select pg_temp.assert_error(
  $q$insert into storage.objects (bucket_id, name) values ('brand', 'pas-un-uuid/x.png')$q$,
  '42501', 'un chemin hors dossier d''entreprise est refusé');
select pg_temp.assert_error(
  $q$insert into storage.objects (bucket_id, name) select 'brand', 'logo.png'$q$,
  '42501', 'un fichier à la racine du stockage est refusé');

delete from storage.objects where name like (select org_d from ids) || '/%';
reset role;
select pg_temp.assert_true(
  (select count(*) from storage.objects where name like (select org_d from ids) || '/%') = 1,
  'Carla ne peut pas supprimer le logo de Denis');

-- ---------------------------------------------------------------------------
-- Emma (simple membre) : lecture seule
-- ---------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '55555555-5555-5555-5555-555555555555', false);
select pg_temp.assert_true(
  (select count(*) from public.brand_profiles where organization_id = (select org_c from ids)) = 1,
  'un membre voit le profil de son entreprise');
update public.brand_profiles set sector = 'Modifié par un membre' where organization_id = (select org_c from ids);
select pg_temp.assert_true(
  (select sector from public.brand_profiles where organization_id = (select org_c from ids)) = 'Garage automobile',
  'un simple membre ne peut pas modifier le profil');
select pg_temp.assert_error(
  $q$insert into storage.objects (bucket_id, name) select 'brand', org_c || '/membre.png' from ids$q$,
  '42501', 'un simple membre ne peut pas déposer de logo');

-- ---------------------------------------------------------------------------
-- Entreprise suspendue : lecture seule
-- ---------------------------------------------------------------------------
reset role;
update public.organizations set status = 'suspended' where id = (select org_c from ids);
set role authenticated;
select set_config('request.jwt.claim.sub', '33333333-3333-3333-3333-333333333333', false);
update public.brand_profiles set sector = 'Après suspension' where organization_id = (select org_c from ids);
select pg_temp.assert_true(
  (select sector from public.brand_profiles) = 'Garage automobile',
  'une entreprise suspendue ne peut plus modifier son profil');
select pg_temp.assert_error(
  $q$insert into storage.objects (bucket_id, name) select 'brand', org_c || '/apres.png' from ids$q$,
  '42501', 'une entreprise suspendue ne peut plus déposer de fichier');

reset role;
\echo 'Tous les tests du profil de marque sont passés.'
