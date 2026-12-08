-- =============================================================================
-- Tests — idées et publications.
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
  ('88888888-8888-8888-8888-888888888888', 'h@exemple.fr', '{"company_name":"Librairie Hugo"}'),
  ('99999999-9999-9999-9999-999999999999', 'i@exemple.fr', '{"company_name":"Opticien Inès"}');

create temp table ids as select
  (select id from public.organizations where created_by = '88888888-8888-8888-8888-888888888888') as org_h,
  (select id from public.organizations where created_by = '99999999-9999-9999-9999-999999999999') as org_i;
grant select on ids to authenticated;

-- Une idée chez Inès (pour tester l'étanchéité)
insert into public.content_ideas (organization_id, created_by, title)
  select org_i, '99999999-9999-9999-9999-999999999999', 'Idée secrète d''Inès' from ids;
create temp table idea_i as select id from public.content_ideas where title like 'Idée secrète%';
grant select on idea_i to authenticated;

set role authenticated;
select set_config('request.jwt.claim.sub', '88888888-8888-8888-8888-888888888888', false);

insert into public.content_ideas (organization_id, title, platform, format)
  select org_h, 'Les coups de cœur du libraire', 'instagram', 'carousel' from ids;
select pg_temp.assert_true(
  (select created_by from public.content_ideas where title = 'Les coups de cœur du libraire')
    = '88888888-8888-8888-8888-888888888888',
  'l''auteur d''une idée est renseigné automatiquement');
select pg_temp.assert_true((select count(*) from public.content_ideas) = 1, 'Hugo ne voit que ses idées');

insert into public.posts (organization_id, platform, title, body)
  select org_h, 'linkedin', 'Rentrée littéraire', 'Notre sélection…' from ids;
update public.posts set status = 'final' where title = 'Rentrée littéraire';
select pg_temp.assert_true(
  (select finalized_at is not null from public.posts where title = 'Rentrée littéraire'),
  'la date de finalisation est enregistrée');

select pg_temp.assert_error(
  $$insert into public.content_ideas (organization_id, title) select org_i, 'Intrusion' from ids$$,
  '42501', 'Hugo ne peut pas créer d''idée chez Inès');
select pg_temp.assert_error(
  $$insert into public.posts (organization_id, platform, title, idea_id)
    select org_h, 'instagram', 'Vol', (select id from idea_i) from ids$$,
  '23503', 'Hugo ne peut pas lier une publication à une idée d''Inès');
select pg_temp.assert_error(
  $$insert into public.content_ideas (organization_id, title, created_by)
    select org_h, 'Usurpation', '99999999-9999-9999-9999-999999999999' from ids$$,
  '42501', 'Hugo ne peut pas attribuer une idée à quelqu''un d''autre');
select pg_temp.assert_error(
  $$delete from public.posts$$, '42501', 'aucune suppression définitive côté client');

update public.content_ideas set title = 'Piratage' where organization_id = (select org_i from ids);
reset role;
select pg_temp.assert_true(
  (select title from public.content_ideas where organization_id = (select org_i from ids)) = 'Idée secrète d''Inès',
  'Hugo ne peut pas modifier une idée d''Inès');

-- Entreprise suspendue : lecture seule
update public.organizations set status = 'suspended' where id = (select org_h from ids);
set role authenticated;
select set_config('request.jwt.claim.sub', '88888888-8888-8888-8888-888888888888', false);
select pg_temp.assert_error(
  $$insert into public.content_ideas (organization_id, title) select org_h, 'Pendant la suspension' from ids$$,
  '42501', 'une entreprise suspendue ne peut plus créer de contenu');
reset role;

\echo 'Tous les tests des contenus sont passés.'
