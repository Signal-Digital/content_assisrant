-- Migration 011 — Recherche d'un compte par e-mail (attribution des rôles d'administration).
create or replace function public.admin_user_by_email(p_email text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select u.id from auth.users u where lower(u.email) = lower(btrim(p_email)) limit 1;
$$;

revoke execute on function public.admin_user_by_email(text) from public, anon, authenticated;
grant execute on function public.admin_user_by_email(text) to service_role;
