-- =============================================================================
-- Journal des tâches planifiées (Vercel Cron) : chaque exécution laisse une trace
-- consultable dans l'administration (les journaux Vercel gratuits ne durent qu'une heure).
-- =============================================================================
create table if not exists public.cron_runs (
  id bigint generated always as identity primary key,
  job text not null check (job ~ '^[a-z_]{1,40}$'),
  ok boolean not null,
  details jsonb not null default '{}'::jsonb,
  ran_at timestamptz not null default now()
);
create index if not exists cron_runs_job_ran_at_idx on public.cron_runs (job, ran_at desc);

alter table public.cron_runs enable row level security;
revoke all on public.cron_runs from anon, authenticated;
grant select, insert, delete on public.cron_runs to service_role;
