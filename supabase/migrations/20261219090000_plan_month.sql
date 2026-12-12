-- « Brio, planifie mon mois » : l'IA propose des idées datées, placées dans le calendrier.
-- 1. Date prévue d'une idée (jour du calendrier, heure de Paris).
alter table public.content_ideas add column planned_for date;

comment on column public.content_ideas.planned_for is
  'Jour prévu dans le calendrier éditorial (idée issue du plan du mois), facultatif.';

grant update (planned_for) on public.content_ideas to authenticated;

create index content_ideas_org_planned on public.content_ideas (organization_id, planned_for)
  where deleted_at is null and planned_for is not null;

-- 2. Coût de l'opération (modifiable dans l'administration, comme les autres).
insert into public.credit_operation_costs (operation_key, label, credits, provider, model, model_params)
values ('plan.generate', 'Planification du mois (calendrier éditorial)', 5, 'anthropic', 'claude-sonnet-5-5',
        '{"effort": "medium", "max_tokens": 16000}')
on conflict (operation_key) do nothing;
