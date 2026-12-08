-- =============================================================================
-- Tests — journal des générations IA.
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
  ('aaaaaaaa-0000-0000-0000-000000000001', 'j@exemple.fr', '{"company_name":"Traiteur Jade"}'),
  ('aaaaaaaa-0000-0000-0000-000000000002', 'k@exemple.fr', '{"company_name":"Plombier Karim"}');

create temp table ids as select
  (select id from public.organizations where created_by = 'aaaaaaaa-0000-0000-0000-000000000001') as org_j,
  (select id from public.organizations where created_by = 'aaaaaaaa-0000-0000-0000-000000000002') as org_k;
grant select on ids to authenticated, service_role;

select pg_temp.assert_true(
  (select count(*) from public.credit_operation_costs where operation_key in ('ideas.generate', 'post.generate')) = 2,
  'les opérations IA ont un coût défini en base');

set role service_role;
insert into public.ai_generations (organization_id, user_id, operation_key, idempotency_key)
  select org_j, 'aaaaaaaa-0000-0000-0000-000000000001', 'ideas.generate', 'cle-unique-1' from ids;
select pg_temp.assert_error(
  $$insert into public.ai_generations (organization_id, user_id, operation_key, idempotency_key)
    select org_j, 'aaaaaaaa-0000-0000-0000-000000000001', 'ideas.generate', 'cle-unique-1' from ids$$,
  '23505', 'un double clic (même clé) ne crée pas une deuxième génération');
select pg_temp.assert_true(
  (select user_last_minute = 1 and org_last_day = 1
   from public.ai_recent_generations((select org_j from ids), 'aaaaaaaa-0000-0000-0000-000000000001')),
  'le compteur de limitation de débit voit la génération récente');
reset role;

set role authenticated;
select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false);
select pg_temp.assert_true((select count(*) from public.ai_generations) = 1, 'Jade voit l''historique de ses générations');
select pg_temp.assert_error(
  $$insert into public.ai_generations (organization_id, operation_key, idempotency_key)
    select org_j, 'ideas.generate', 'triche-123' from ids$$,
  '42501', 'Jade ne peut pas écrire elle-même dans le journal');
select pg_temp.assert_error(
  $$update public.ai_generations set status = 'failed'$$, '42501', 'Jade ne peut pas modifier une génération');
select pg_temp.assert_error(
  $$select * from public.ai_recent_generations((select org_j from ids), auth.uid())$$,
  '42501', 'la fonction de limitation est réservée au serveur');
select pg_temp.assert_true((select count(*) from public.ai_model_pricing) = 0, 'les tarifs fournisseurs ne sont pas visibles des clients');

select set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000002', false);
select pg_temp.assert_true((select count(*) from public.ai_generations) = 0, 'Karim ne voit pas les générations de Jade');
reset role;

\echo 'Tous les tests des générations IA sont passés.'
