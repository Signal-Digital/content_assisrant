-- =============================================================================
-- Tests — moteur de crédits et droits d'accès.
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

-- Ces tests partent d'un portefeuille vide : bonus d'inscription désactivé ici
-- (il est testé dans 009_billing).
update public.platform_settings set value = '0' where key = 'signup_bonus_credits';

insert into auth.users (id, email, raw_user_meta_data) values
  ('66666666-6666-6666-6666-666666666666', 'f@exemple.fr', '{"company_name":"Pizzeria Fanny"}'),
  ('77777777-7777-7777-7777-777777777777', 'g@exemple.fr', '{"company_name":"Coiffure Gil"}');

create temp table ids as select
  (select id from public.organizations where created_by = '66666666-6666-6666-6666-666666666666') as org_f,
  (select id from public.organizations where created_by = '77777777-7777-7777-7777-777777777777') as org_g;
grant select on ids to authenticated, service_role;

select pg_temp.assert_true(
  (select balance = 0 and reserved = 0 from public.credit_wallets where organization_id = (select org_f from ids)),
  'un portefeuille vide est créé avec l''entreprise');

insert into public.credit_operation_costs (operation_key, label, credits) values
  ('post.generate', 'Rédaction d''une publication', 3),
  ('ideas.generate', 'Génération d''idées', 2)
  on conflict (operation_key) do update set credits = excluded.credits, is_active = true;
insert into public.plans (code, name, monthly_credits, is_public) values ('essai', 'Offre test', 100, true);

-- ---------------------------------------------------------------------------
-- Serveur (service_role)
-- ---------------------------------------------------------------------------
set role service_role;

select public.credits_grant((select org_f from ids), 10, 'grant_subscription', 'facture-1');
select public.credits_grant((select org_f from ids), 10, 'grant_subscription', 'facture-1');
select pg_temp.assert_true(
  (select balance from public.credit_wallets where organization_id = (select org_f from ids)) = 10,
  'une attribution rejouée avec la même clé n''est comptée qu''une fois');

create temp table r1 as select public.credits_reserve((select org_f from ids), 'post.generate', 'op-1') as id;
select pg_temp.assert_true(
  (select public.credits_reserve((select org_f from ids), 'post.generate', 'op-1')) = (select id from r1),
  'une réservation rejouée renvoie la même réservation');
select pg_temp.assert_true(
  (select balance = 7 and reserved = 3 from public.credit_wallets where organization_id = (select org_f from ids)),
  'la réservation bloque le coût lu en base (3 crédits)');

select public.credits_capture((select id from r1));
select public.credits_capture((select id from r1));
select pg_temp.assert_true(
  (select balance = 7 and reserved = 0 from public.credit_wallets where organization_id = (select org_f from ids)),
  'la capture débite définitivement, une seule fois');
select public.credits_release((select id from r1));
select pg_temp.assert_true(
  (select balance from public.credit_wallets where organization_id = (select org_f from ids)) = 7,
  'une réservation déjà capturée ne peut plus être remboursée');

create temp table r2 as select public.credits_reserve((select org_f from ids), 'ideas.generate', 'op-2') as id;
select public.credits_release((select id from r2), 'Erreur du fournisseur IA');
select pg_temp.assert_true(
  (select balance = 7 and reserved = 0 from public.credit_wallets where organization_id = (select org_f from ids)),
  'un échec rembourse intégralement la réservation');

select pg_temp.assert_error(
  $$select public.credits_reserve((select org_f from ids), 'post.generate', 'op-3', 5)$$,
  'P0001', 'une opération plus chère que le solde est refusée (crédits insuffisants)');
select pg_temp.assert_true(
  (select balance = 7 and reserved = 0 from public.credit_wallets where organization_id = (select org_f from ids)),
  'un refus pour crédits insuffisants ne touche pas au solde');
select pg_temp.assert_error(
  $$select public.credits_reserve((select org_f from ids), 'operation.inconnue', 'op-4')$$,
  'P0002', 'une opération sans coût défini est refusée');

-- Réservation orpheline (opération plantée) libérée par la tâche planifiée
create temp table r3 as select public.credits_reserve((select org_f from ids), 'ideas.generate', 'op-5') as id;
select pg_temp.assert_true(public.credits_expire_stale_reservations(interval '0 seconds') = 1,
  'les réservations en suspens sont libérées automatiquement');
select pg_temp.assert_true(
  (select balance = 7 and reserved = 0 from public.credit_wallets where organization_id = (select org_f from ids)),
  'après libération automatique, le solde est rétabli');

select pg_temp.assert_true(
  (select sum(amount) from public.credit_transactions where organization_id = (select org_f from ids))
  = (select balance from public.credit_wallets where organization_id = (select org_f from ids)),
  'le grand livre et le solde concordent');

select pg_temp.assert_error(
  $$update public.credit_transactions set amount = 1000$$,
  '42501', 'le grand livre ne peut pas être modifié, même par le serveur');

-- ---------------------------------------------------------------------------
-- Fanny (cliente)
-- ---------------------------------------------------------------------------
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '66666666-6666-6666-6666-666666666666', false);

select pg_temp.assert_true((select balance from public.credit_wallets) = 7, 'Fanny lit son solde');
select pg_temp.assert_true((select count(*) from public.credit_wallets) = 1, 'Fanny ne voit que son portefeuille');
select pg_temp.assert_true((select count(*) from public.credit_transactions) > 0, 'Fanny lit son historique');
select pg_temp.assert_true((select count(*) from public.plans) = 4 and not exists (select 1 from public.plans where code = 'accompagnement'),
  'Fanny voit les offres publiques, pas l''accompagnement');

select pg_temp.assert_error(
  $$update public.credit_wallets set balance = 99999$$, '42501', 'Fanny ne peut pas modifier son solde');
select pg_temp.assert_error(
  $$insert into public.credit_transactions (organization_id, type, amount, credits, balance_after)
    select org_f, 'purchase', 500, 500, 500 from ids$$,
  '42501', 'Fanny ne peut pas s''inscrire des crédits');
select pg_temp.assert_error(
  $$select public.credits_grant((select org_f from ids), 500, 'purchase', 'triche')$$,
  '42501', 'Fanny ne peut pas appeler la fonction d''attribution');
select pg_temp.assert_error(
  $$select public.credits_release('00000000-0000-0000-0000-000000000000')$$,
  '42501', 'Fanny ne peut pas appeler le remboursement');
select pg_temp.assert_error(
  $$update public.credit_operation_costs set credits = 0$$, '42501', 'Fanny ne peut pas changer le coût des opérations');
select pg_temp.assert_error(
  $$insert into public.subscriptions (organization_id, plan_id, source, status)
    select org_f, (select id from public.plans limit 1), 'manual', 'active' from ids$$,
  '42501', 'Fanny ne peut pas s''attribuer un abonnement');

-- ---------------------------------------------------------------------------
-- Gil (autre entreprise)
-- ---------------------------------------------------------------------------
select set_config('request.jwt.claim.sub', '77777777-7777-7777-7777-777777777777', false);
select pg_temp.assert_true(
  (select count(*) from public.credit_wallets where organization_id = (select org_f from ids)) = 0,
  'Gil ne voit pas le solde de Fanny');
select pg_temp.assert_true(
  (select count(*) from public.credit_transactions where organization_id = (select org_f from ids)) = 0,
  'Gil ne voit pas l''historique de Fanny');

reset role;
\echo 'Tous les tests des crédits sont passés.'
