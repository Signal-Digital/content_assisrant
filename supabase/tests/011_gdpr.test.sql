-- =============================================================================
-- Tests — RGPD : suppression de compte, registre des demandes, corbeille.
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

update public.platform_settings set value = '0' where key = 'signup_bonus_credits';

insert into auth.users (id, email, raw_user_meta_data) values
  ('abcd0011-0000-0000-0000-000000000001', 'staff@exemple.fr', '{"company_name":"Brio support"}'),
  ('abcd0011-0000-0000-0000-000000000002', 'lea@exemple.fr', '{"company_name":"Fleurs Léa"}'),
  ('abcd0011-0000-0000-0000-000000000003', 'tom@exemple.fr', '{"company_name":"Garage Tom"}');

create temp table g as select
  (select id from public.organizations where created_by = 'abcd0011-0000-0000-0000-000000000002') as org_l,
  (select id from public.organizations where created_by = 'abcd0011-0000-0000-0000-000000000003') as org_t;
grant select on g to authenticated, service_role;

set role service_role;
-- Geste commercial fait par un membre de l'équipe sur l'entreprise de Tom.
select public.credits_adjust((select org_t from g), 25, 'abcd0011-0000-0000-0000-000000000001',
  'Geste commercial', 'gdpr-adj-1');
insert into public.audit_logs (actor_id, actor_role, organization_id, action)
  values ('abcd0011-0000-0000-0000-000000000001', 'admin', (select org_t from g), 'credits.adjust');
-- Corbeille de Léa : une photo supprimée il y a 40 jours, une il y a 5 jours,
-- une ancienne encore utilisée par un visuel actif.
insert into public.media_assets (id, organization_id, storage_path, mime_type, size_bytes, deleted_at, metadata) values
  ('abcd0011-0000-0000-0000-0000000000a1', (select org_l from g), (select org_l from g) || '/vieille.jpg',
   'image/jpeg', 1000, now() - interval '40 days', '{"thumb_path":"x/thumbs/vieille.jpg"}'),
  ('abcd0011-0000-0000-0000-0000000000a2', (select org_l from g), (select org_l from g) || '/recente.jpg',
   'image/jpeg', 1000, now() - interval '5 days', '{}'),
  ('abcd0011-0000-0000-0000-0000000000a3', (select org_l from g), (select org_l from g) || '/utilisee.jpg',
   'image/jpeg', 1000, now() - interval '40 days', '{}');
insert into public.photo_projects (organization_id, source_asset_id, aspect_ratio)
  values ((select org_l from g), 'abcd0011-0000-0000-0000-0000000000a3', '1:1');

select pg_temp.assert_true(
  (select array_agg(id) = array['abcd0011-0000-0000-0000-0000000000a1'::uuid]
   from public.media_purge_candidates(30)),
  'corbeille : seule la photo supprimée depuis plus de 30 jours et inutilisée est à purger');
select pg_temp.assert_true(
  (select thumbnail_path = 'x/thumbs/vieille.jpg' from public.media_purge_candidates(30)),
  'corbeille : la miniature est purgée avec la photo');

-- Suppression du compte du membre de l'équipe (API d'administration de Supabase Auth) :
-- l'historique de Tom reste intact.
reset role;
delete from auth.users where id = 'abcd0011-0000-0000-0000-000000000001';
set role service_role;
select pg_temp.assert_true(
  (select amount = 25 and actor_id is null and reason = 'Geste commercial'
   from public.credit_transactions where idempotency_key = 'gdpr-adj-1'),
  'compte supprimé : l''écriture de crédits reste, sans son auteur');
select pg_temp.assert_true(
  (select count(*) = 1 from public.audit_logs where organization_id = (select org_t from g)
     and action = 'credits.adjust' and actor_id is null),
  'compte supprimé : le journal reste, sans la personne');
select pg_temp.assert_error(
  $$update public.credit_transactions set amount = 999 where idempotency_key = 'gdpr-adj-1'$$, '42501',
  'le grand livre reste en ajout seul (montant non modifiable)');
select pg_temp.assert_error(
  $$update public.credit_transactions set actor_id = null, reason = 'autre' where idempotency_key = 'gdpr-adj-1'$$,
  '42501', 'effacer l''auteur ne permet pas de modifier autre chose');

-- Suppression complète d'un client : entreprise puis compte.
delete from public.organizations where id = (select org_l from g);
reset role;
delete from auth.users where id = 'abcd0011-0000-0000-0000-000000000002';
set role service_role;
select pg_temp.assert_true(
  (select count(*) = 0 from public.media_assets where organization_id = (select org_l from g))
  and (select count(*) = 0 from public.profiles where id = 'abcd0011-0000-0000-0000-000000000002')
  and (select count(*) = 0 from public.credit_wallets where organization_id = (select org_l from g)),
  'suppression d''un client : entreprise, fichiers référencés, portefeuille et profil effacés');

insert into public.data_requests (type, details) values ('deletion', '{"files":3}');
reset role;

-- Le registre RGPD n'est pas lisible depuis le navigateur.
set role authenticated;
select set_config('request.jwt.claim.sub', 'abcd0011-0000-0000-0000-000000000003', false);
select pg_temp.assert_error($$select count(*) from public.data_requests$$, '42501',
  'le registre des demandes RGPD n''est pas lisible par les clients');
select pg_temp.assert_error($$select * from public.media_purge_candidates(30)$$, '42501',
  'la liste de purge n''est pas accessible aux clients');
select pg_temp.assert_error($$select count(*) from public.cron_runs$$, '42501',
  'le journal des tâches planifiées n''est pas lisible par les clients');
reset role;

set role service_role;
insert into public.cron_runs (job, ok, details) values ('purge', true, '{"media":0}');
select pg_temp.assert_true((select count(*) >= 1 from public.cron_runs where job = 'purge'),
  'le serveur enregistre les exécutions des tâches planifiées');
select pg_temp.assert_error($$insert into public.cron_runs (job, ok) values ('Nom Invalide!', true)$$, '23514',
  'un nom de tâche invalide est refusé');
reset role;

do $$ begin raise notice 'Tous les tests RGPD sont passés.'; end $$;
