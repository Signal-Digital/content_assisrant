-- =============================================================================
-- Tests — abonnements, crédits mensuels, report plafonné, bonus d'inscription.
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

update public.platform_settings set value = '30' where key = 'signup_bonus_credits';

insert into auth.users (id, email, raw_user_meta_data) values
  ('99999999-0000-0000-0000-000000000001', 'k@exemple.fr', '{"company_name":"Kiosque Karim"}'),
  ('99999999-0000-0000-0000-000000000002', 'l@exemple.fr', '{"company_name":"Librairie Léa"}');

create temp table b as select
  (select id from public.organizations where created_by = '99999999-0000-0000-0000-000000000001') as org_k,
  (select id from public.organizations where created_by = '99999999-0000-0000-0000-000000000002') as org_l,
  (select id from public.plans where code = 'pro') as pro,
  (select id from public.plans where code = 'essentiel') as essentiel;
grant select on b to authenticated, service_role;

create or replace function pg_temp.bal(o uuid) returns integer language sql as
$$ select balance from public.credit_wallets where organization_id = o $$;

-- Bonus d'inscription -------------------------------------------------------
select pg_temp.assert_true(pg_temp.bal((select org_k from b)) = 30, 'une nouvelle entreprise reçoit 30 crédits offerts');
select pg_temp.assert_true(
  (select access_mode = 'trial' from public.organizations where id = (select org_k from b)),
  'une nouvelle entreprise est en période d''essai');
select pg_temp.assert_true(
  (select count(*) = 1 from public.credit_transactions
   where organization_id = (select org_k from b) and idempotency_key = 'signup_bonus'),
  'le bonus est tracé dans l''historique');

set role service_role;
select public.credits_grant((select org_k from b), 30, 'grant_manual', 'signup_bonus', null, 'Crédits offerts à l''inscription');
select pg_temp.assert_true(pg_temp.bal((select org_k from b)) = 30, 'le bonus ne peut être attribué qu''une fois par entreprise');

-- Offres ---------------------------------------------------------------------
select pg_temp.assert_true(
  (select count(*) = 3 from public.plans where is_public and is_active and code in ('essentiel', 'pro', 'business')),
  'les trois offres publiques existent');
select pg_temp.assert_true(
  (select price_cents = 3900 and monthly_credits = 400 and credit_rollover = 'capped' and rollover_cap = 800
   from public.plans where code = 'pro'),
  'l''offre Pro : 39 €, 400 crédits, report plafonné à 800');

-- Abonnement Stripe ----------------------------------------------------------
select public.subscription_sync_stripe((select org_k from b), (select pro from b), 'sub_K1', 'active',
  now(), now() + interval '1 month', false);
select pg_temp.assert_true(
  (select access_mode = 'subscription' from public.organizations where id = (select org_k from b)),
  'un abonnement payant actif donne l''accès « abonnement »');

select public.credits_grant_period((select org_k from b), (select pro from b), 'invoice:in_1', 'in_1');
select public.credits_grant_period((select org_k from b), (select pro from b), 'invoice:in_1', 'in_1');
select pg_temp.assert_true(pg_temp.bal((select org_k from b)) = 430,
  'facture payée : 400 crédits ajoutés une seule fois (bonus conservé)');

select public.credits_grant_period((select org_k from b), (select pro from b), 'invoice:in_2', 'in_2');
select pg_temp.assert_true(pg_temp.bal((select org_k from b)) = 800,
  'mois suivant : report plafonné, solde ramené à 800 au maximum');
select pg_temp.assert_true(
  (select credits = 30 and amount = -30 from public.credit_transactions
   where organization_id = (select org_k from b) and type = 'expiry'),
  'l''excédent expiré (30) est tracé dans l''historique');

create temp table r as select public.credits_reserve((select org_k from b), 'post.generate', 'op-billing-1') as id;
select public.credits_capture((select id from r));
select public.credits_grant_period((select org_k from b), (select pro from b), 'invoice:in_3', 'in_3');
select pg_temp.assert_true(pg_temp.bal((select org_k from b)) = 800,
  'le report reste plafonné après consommation');

select pg_temp.assert_true(
  (select public.credits_grant_period((select org_l from b), (select pro from b), 'autre', 'in_1')) =
  (select id from public.credit_transactions where stripe_invoice_id = 'in_1'),
  'une facture Stripe déjà créditée n''est jamais recréditée');

-- Changement d'offre (même abonnement Stripe) puis résiliation
select public.subscription_sync_stripe((select org_k from b), (select essentiel from b), 'sub_K1', 'active',
  now(), now() + interval '1 month', true);
select pg_temp.assert_true(
  (select count(*) = 1 from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.organization_id = (select org_k from b) and p.code = 'essentiel' and s.cancel_at_period_end),
  'le changement d''offre met à jour le même abonnement');
select public.subscription_sync_stripe((select org_k from b), (select pro from b), 'sub_K1', 'active',
  now(), now() + interval '1 month', false, now() - interval '1 hour');
select pg_temp.assert_true(
  (select p.code = 'essentiel' from public.subscriptions s join public.plans p on p.id = s.plan_id
   where s.stripe_subscription_id = 'sub_K1'),
  'un événement Stripe reçu en retard n''écrase pas un état plus récent');
select public.subscription_sync_stripe((select org_k from b), (select essentiel from b), 'sub_K1', 'canceled',
  now(), now(), false, now() + interval '1 second');
select pg_temp.assert_true(
  (select access_mode = 'none' from public.organizations where id = (select org_k from b)),
  'après résiliation, l''entreprise n''a plus d''accès abonnement');
select pg_temp.assert_true(pg_temp.bal((select org_k from b)) = 800,
  'après résiliation, les crédits restants sont conservés');

select pg_temp.assert_error(
  $$select public.subscription_sync_stripe((select org_l from b), (select pro from b), 'sub_K1', 'active', now(), now(), false)$$,
  '42501', 'un abonnement Stripe ne peut pas changer d''entreprise');

-- Accompagnement (sans Stripe) -----------------------------------------------
create temp table m as select public.subscription_assign_manual((select org_l from b), 'accompagnement', null, 'Client accompagné') as id;
select pg_temp.assert_true(
  (select access_mode = 'included' from public.organizations where id = (select org_l from b)),
  'un accompagnement donne l''accès « inclus »');
select pg_temp.assert_true(pg_temp.bal((select org_l from b)) = 430,
  'l''accompagnement crédite le premier mois immédiatement');

select pg_temp.assert_true(public.credits_renew_manual_subscriptions() = 0,
  'aucun renouvellement avant la fin de la période');
reset role;
update public.subscriptions set current_period_start = now() - interval '1 month 2 days',
  current_period_end = now() - interval '2 days' where id = (select id from m);
set role service_role;
select pg_temp.assert_true(public.credits_renew_manual_subscriptions() = 1, 'une période échue est renouvelée');
select pg_temp.assert_true(public.credits_renew_manual_subscriptions() = 0, 'le renouvellement n''est pas rejoué');
select pg_temp.assert_true(pg_temp.bal((select org_l from b)) = 800, 'crédits du nouveau mois, report plafonné');
select pg_temp.assert_true(
  (select current_period_end > now() from public.subscriptions where id = (select id from m)),
  'la période de l''accompagnement est avancée');

select public.subscription_sync_stripe((select org_l from b), (select pro from b), 'sub_L1', 'active',
  now(), now() + interval '1 month', false);
select pg_temp.assert_true(
  (select status = 'canceled' from public.subscriptions where id = (select id from m))
  and (select access_mode = 'subscription' from public.organizations where id = (select org_l from b)),
  'un abonnement payant remplace l''accompagnement');
select pg_temp.assert_error(
  $$select public.subscription_assign_manual((select org_l from b), 'accompagnement', null)$$,
  '23505', 'pas d''accompagnement par-dessus un abonnement payant');

-- Droits des clients ---------------------------------------------------------
reset role;
set role authenticated;
select set_config('request.jwt.claim.sub', '99999999-0000-0000-0000-000000000001', false);
select pg_temp.assert_error($$select count(*) from public.stripe_events$$, '42501',
  'un client ne lit pas les événements Stripe');
select pg_temp.assert_error($$select count(*) from public.platform_settings$$, '42501',
  'un client ne lit pas les réglages de la plateforme');
select pg_temp.assert_error(
  $$select public.credits_grant_period((select org_k from b), (select pro from b), 'x')$$, '42501',
  'un client ne peut pas s''attribuer des crédits mensuels');
select pg_temp.assert_error(
  $$select public.subscription_assign_manual((select org_k from b), 'accompagnement', null)$$, '42501',
  'un client ne peut pas s''attribuer un accompagnement');
select pg_temp.assert_true(
  (select count(*) = 1 from public.subscriptions),
  'un client ne voit que les abonnements de son entreprise');
reset role;

do $$ begin raise notice 'Tous les tests de facturation sont passés.'; end $$;
