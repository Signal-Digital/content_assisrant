-- =============================================================================
-- Tests — administration : double authentification, ajustements, statistiques.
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
  ('abcd0010-0000-0000-0000-000000000001', 'admin@exemple.fr', '{"company_name":"Brio"}'),
  ('abcd0010-0000-0000-0000-000000000002', 'marc@exemple.fr', '{"company_name":"Menuiserie Marc"}'),
  ('abcd0010-0000-0000-0000-000000000003', 'nora@exemple.fr', '{"company_name":"Nora Couture"}');
update public.profiles set platform_role = 'admin' where id = 'abcd0010-0000-0000-0000-000000000001';

create temp table a as select
  (select id from public.organizations where created_by = 'abcd0010-0000-0000-0000-000000000002') as org_m,
  (select id from public.organizations where created_by = 'abcd0010-0000-0000-0000-000000000003') as org_n;
grant select on a to authenticated, service_role;

-- Données : un abonnement payant (Pro), un accompagnement, des générations IA.
set role service_role;
select public.subscription_sync_stripe((select org_m from a), (select id from public.plans where code = 'pro'),
  'sub_admin_1', 'active', now(), now() + interval '1 month', false);
select public.credits_grant_period((select org_m from a), (select id from public.plans where code = 'pro'), 'invoice:in_admin_1', 'in_admin_1');
select public.subscription_assign_manual((select org_n from a), 'accompagnement', 'abcd0010-0000-0000-0000-000000000001', 'Test');
reset role;
insert into public.credit_operation_costs (operation_key, label, credits) values ('post.generate', 'Rédaction', 3)
  on conflict (operation_key) do nothing;
insert into public.ai_generations (organization_id, operation_key, idempotency_key, status, provider, model, cost_usd_estimated, credits_charged)
values ((select org_m from a), 'post.generate', 'admin-test-1', 'succeeded', 'anthropic', 'claude-sonnet-5-5', 0.012, 3),
       ((select org_m from a), 'post.generate', 'admin-test-2', 'failed', 'anthropic', 'claude-sonnet-5-5', 0.002, null),
       ((select org_n from a), 'post.generate', 'admin-test-3', 'succeeded', 'anthropic', 'claude-sonnet-5-5', 0.010, 3);

set role service_role;

-- Statistiques ---------------------------------------------------------------
create temp table ov as select public.admin_overview() as v;
select pg_temp.assert_true((select (v ->> 'mrr_cents')::int >= 3900 from ov), 'le revenu mensuel compte l''abonnement Pro (39 €)');
select pg_temp.assert_true((select (v ->> 'paying_orgs')::int >= 1 and (v ->> 'manual_orgs')::int >= 1 from ov),
  'clients payants et accompagnements comptés séparément');
select pg_temp.assert_true((select (v ->> 'ai_cost_usd_30d')::numeric >= 0.024 from ov), 'le coût IA des 30 jours est additionné');

select pg_temp.assert_true(
  (select calls >= 3 and failed >= 1 and cost_usd >= 0.024 and credits >= 6
   from public.admin_ai_costs(now() - interval '1 day') c
   where c.model = 'claude-sonnet-5-5' and c.operation_key = 'post.generate'
  ),
  'coûts IA regroupés par modèle et opération');

select pg_temp.assert_true(
  (select count(*) = 1 from public.admin_organizations('marc@exemple', 50, 0)),
  'recherche d''une entreprise par l''e-mail d''un membre');
select pg_temp.assert_true(
  (select plan_name = 'Pro' and owner_email = 'marc@exemple.fr' and balance = 400
   from public.admin_organizations('Menuiserie', 50, 0)),
  'la liste donne offre, propriétaire et solde');
select pg_temp.assert_true(
  (select count(*) = 1 and bool_and(email = 'marc@exemple.fr' and role = 'owner')
   from public.admin_organization_members((select org_m from a))),
  'les membres d''une entreprise avec leur e-mail');
select pg_temp.assert_true(
  (select count(*) >= 1 from public.admin_staff() where email = 'admin@exemple.fr'),
  'la liste de l''équipe contient l''administrateur');

-- Ajustements ----------------------------------------------------------------
select public.credits_adjust((select org_m from a), 50, 'abcd0010-0000-0000-0000-000000000001', 'Geste commercial', 'adj-1');
select public.credits_adjust((select org_m from a), 50, 'abcd0010-0000-0000-0000-000000000001', 'Geste commercial', 'adj-1');
select pg_temp.assert_true(
  (select balance = 450 from public.credit_wallets where organization_id = (select org_m from a)),
  'un ajustement rejoué n''est compté qu''une fois');
select public.credits_adjust((select org_m from a), -20, 'abcd0010-0000-0000-0000-000000000001', 'Correction d''erreur', 'adj-2');
select pg_temp.assert_true(
  (select balance = 430 from public.credit_wallets where organization_id = (select org_m from a)),
  'un retrait de crédits est possible');
select pg_temp.assert_true(
  (select reason = 'Correction d''erreur' and amount = -20 and credits = 20 and actor_id is not null
   from public.credit_transactions where idempotency_key = 'adj-2'),
  'l''ajustement garde le motif et l''auteur');
select pg_temp.assert_error(
  $$select public.credits_adjust((select org_m from a), -10000, null, 'Trop', 'adj-3')$$, 'P0001',
  'un retrait ne peut pas rendre le solde négatif');
select pg_temp.assert_error(
  $$select public.credits_adjust((select org_m from a), 5, null, '', 'adj-4')$$, '22023',
  'un ajustement sans motif est refusé');

-- Accès depuis le navigateur -----------------------------------------------------
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', 'abcd0010-0000-0000-0000-000000000001', false);
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select pg_temp.assert_error($$select public.admin_overview()$$, '42501',
  'même un administrateur n''appelle pas les statistiques depuis le navigateur');
select pg_temp.assert_error(
  $$select public.credits_adjust((select org_m from a), 50, null, 'Pirate', 'adj-5')$$, '42501',
  'un ajustement de crédits est impossible depuis le navigateur');
select pg_temp.assert_true((select count(*) >= 3 from public.organizations),
  'administrateur en double authentification : lecture de toutes les entreprises');
select set_config('request.jwt.claims', '{"aal":"aal1"}', false);
select pg_temp.assert_true((select count(*) = 1 from public.organizations),
  'administrateur sans double authentification : seulement son entreprise');
select set_config('request.jwt.claim.sub', 'abcd0010-0000-0000-0000-000000000002', false);
select set_config('request.jwt.claims', '{"aal":"aal2"}', false);
select pg_temp.assert_true((select count(*) = 1 from public.organizations),
  'un client en double authentification ne voit toujours que son entreprise');
select set_config('request.jwt.claims', '', false);
reset role;

do $$ begin raise notice 'Tous les tests d''administration sont passés.'; end $$;
