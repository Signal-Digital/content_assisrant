-- =============================================================================
-- Tests d'isolation (RLS) — identité et entreprises.
-- Chaque assertion lève une exception en cas d'échec.
-- =============================================================================
\set ON_ERROR_STOP on

create or replace function pg_temp.assert_true(cond boolean, label text) returns void
language plpgsql as $$
begin
  if cond is distinct from true then raise exception 'ÉCHEC : %', label; end if;
  raise notice 'OK : %', label;
end $$;

-- Exécute une requête en tant qu'utilisateur et vérifie qu'elle est REFUSÉE.
create or replace function pg_temp.assert_denied(sql text, label text) returns void
language plpgsql as $$
begin
  begin
    execute sql;
  exception when insufficient_privilege then
    raise notice 'OK (refusé) : %', label;
    return;
  end;
  raise exception 'ÉCHEC (aurait dû être refusé) : %', label;
end $$;

-- Jeu de données : deux entreprises clientes indépendantes
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'a@exemple.fr', '{"full_name":"Alice","company_name":"Boulangerie Alice"}'),
  ('22222222-2222-2222-2222-222222222222', 'b@exemple.fr', '{"full_name":"Bruno"}');

select pg_temp.assert_true(
  (select count(*) from public.profiles) = 2, 'un profil créé par inscription');
select pg_temp.assert_true(
  (select name from public.organizations where created_by = '11111111-1111-1111-1111-111111111111') = 'Boulangerie Alice',
  'entreprise nommée depuis le formulaire');
select pg_temp.assert_true(
  (select name from public.organizations where created_by = '22222222-2222-2222-2222-222222222222') = 'Mon entreprise',
  'nom par défaut si non renseigné');
select pg_temp.assert_true(
  (select role from public.organization_members where user_id = '11111111-1111-1111-1111-111111111111') = 'owner',
  'le créateur est propriétaire');
select pg_temp.assert_true(
  (select default_organization_id is not null from public.profiles where id = '11111111-1111-1111-1111-111111111111'),
  'entreprise par défaut renseignée');

create temp table ids as
  select
    (select id from public.organizations where created_by = '11111111-1111-1111-1111-111111111111') as org_a,
    (select id from public.organizations where created_by = '22222222-2222-2222-2222-222222222222') as org_b;
grant select on ids to authenticated, anon;

-- ---------------------------------------------------------------------------
-- En tant qu'Alice
-- ---------------------------------------------------------------------------
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

select pg_temp.assert_true((select count(*) from public.organizations) = 1, 'Alice ne voit qu''une entreprise');
select pg_temp.assert_true(
  (select id from public.organizations) = (select org_a from ids), 'Alice voit SA propre entreprise');
select pg_temp.assert_true(
  not exists (select 1 from public.organizations where id = (select org_b from ids)), 'Alice ne voit pas l''entreprise de Bruno');
select pg_temp.assert_true((select count(*) from public.profiles) = 1, 'Alice ne voit que son profil');
select pg_temp.assert_true((select count(*) from public.organization_members) = 1, 'Alice ne voit que ses membres');

-- Modification de l'entreprise d'autrui : aucune ligne touchée
update public.organizations set name = 'Piratée' where id = (select org_b from ids);
reset role;
select pg_temp.assert_true(
  (select name from public.organizations where id = (select org_b from ids)) = 'Mon entreprise',
  'Alice ne peut pas renommer l''entreprise de Bruno');
set role authenticated;

-- Modification autorisée de son entreprise
update public.organizations set name = 'Boulangerie Alice & Fils' where id = (select org_a from ids);
select pg_temp.assert_true(
  (select name from public.organizations where id = (select org_a from ids)) = 'Boulangerie Alice & Fils',
  'Alice peut renommer son entreprise');

select pg_temp.assert_denied(
  $q$update public.profiles set platform_role = 'admin' where id = '11111111-1111-1111-1111-111111111111'$q$,
  'Alice ne peut pas se donner le rôle administrateur');
select pg_temp.assert_denied(
  $q$update public.profiles set status = 'active' where id = '11111111-1111-1111-1111-111111111111'$q$,
  'Alice ne peut pas modifier son statut');
select pg_temp.assert_denied(
  $q$update public.organizations set status = 'active', access_mode = 'included'$q$,
  'Alice ne peut pas s''attribuer un accès inclus');
select pg_temp.assert_denied(
  $q$insert into public.organization_members (organization_id, user_id, role)
     select org_b, '11111111-1111-1111-1111-111111111111', 'owner' from ids$q$,
  'Alice ne peut pas s''ajouter à l''entreprise de Bruno');
select pg_temp.assert_denied(
  $q$update public.profiles set default_organization_id = (select org_b from ids)
     where id = '11111111-1111-1111-1111-111111111111'$q$,
  'Alice ne peut pas choisir l''entreprise de Bruno comme entreprise active');
select pg_temp.assert_denied(
  $q$insert into public.organizations (name) values ('Nouvelle')$q$,
  'Alice ne peut pas créer d''entreprise directement');
select pg_temp.assert_denied(
  $q$delete from public.organizations$q$,
  'Alice ne peut pas supprimer d''entreprise');
select pg_temp.assert_denied(
  $q$select * from public.audit_logs$q$,
  'Alice ne peut pas lire le journal d''audit');

update public.profiles set full_name = 'Alice Martin' where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.assert_true(
  (select full_name from public.profiles) = 'Alice Martin', 'Alice peut modifier son nom');

-- ---------------------------------------------------------------------------
-- Visiteur non connecté
-- ---------------------------------------------------------------------------
reset role;
set role anon;
select set_config('request.jwt.claim.sub', '', false);
select pg_temp.assert_denied($q$select * from public.organizations$q$, 'un visiteur ne lit aucune entreprise');
select pg_temp.assert_denied($q$select * from public.profiles$q$, 'un visiteur ne lit aucun profil');

-- ---------------------------------------------------------------------------
-- Compte suspendu : plus aucun accès aux données de l'entreprise
-- ---------------------------------------------------------------------------
reset role;
update public.profiles set status = 'suspended' where id = '11111111-1111-1111-1111-111111111111';
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);
select pg_temp.assert_true((select count(*) from public.organizations) = 0, 'un compte suspendu ne voit plus son entreprise');

-- ---------------------------------------------------------------------------
-- Administrateur plateforme : lecture globale
-- ---------------------------------------------------------------------------
reset role;
update public.profiles set platform_role = 'admin' where id = '22222222-2222-2222-2222-222222222222';
set role authenticated;
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
select set_config('request.jwt.claims', '{"aal":"aal1"}', false);
select pg_temp.assert_true((select count(*) from public.organizations) = 1,
  'sans double authentification, un administrateur ne voit que son entreprise');
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select pg_temp.assert_true((select count(*) from public.organizations) = 2, 'l''administrateur voit toutes les entreprises');
select pg_temp.assert_denied($q$select * from public.audit_logs$q$, 'même un admin ne lit pas l''audit depuis le navigateur');
select set_config('request.jwt.claims', '', false);

reset role;
\echo 'Tous les tests RLS identité sont passés.'
