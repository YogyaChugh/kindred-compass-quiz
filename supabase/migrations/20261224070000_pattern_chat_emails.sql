-- Addresses of people who ticked "Meant2Bae can email me now and then" when they had their
-- pattern emailed. Only the address and the date. Safe to run more than once.
-- Same rules as the counters: only the site's server can add one, visitors can do nothing.

create schema if not exists pattern_private;
revoke all on schema pattern_private from public, anon, authenticated;

create table if not exists pattern_private.emails (
  email text primary key check (char_length(email) <= 254),
  created_at timestamptz not null default now()
);
alter table pattern_private.emails enable row level security;
revoke all on pattern_private.emails from public, anon, authenticated;

create or replace function public.pattern_keep_email(p_email text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into pattern_private.emails (email) values (p_email) on conflict (email) do nothing;
$$;

revoke all on function public.pattern_keep_email(text) from public, anon, authenticated;
grant execute on function public.pattern_keep_email(text) to service_role;
