-- Counters for the pattern chat's daily limits. Safe to run more than once.
--
-- Only the site's server, using the project's secret key, can count. Visitors, signed in or
-- not, can't read, change or call any of this, even with the public key.
-- Nothing anyone says is kept: visitors are random ids and addresses are one-way fingerprints.

create schema if not exists pattern_private;
revoke all on schema pattern_private from public, anon, authenticated;

create table if not exists pattern_private.counts (
  key text primary key,
  n integer not null,
  expires_at timestamptz not null
);
create index if not exists counts_expires_at on pattern_private.counts (expires_at);
alter table pattern_private.counts enable row level security;
revoke all on pattern_private.counts from public, anon, authenticated;

-- Adds to a counter in one step, so requests at the same moment can't slip past a limit.
create or replace function public.pattern_count(p_key text, p_ttl_seconds integer, p_by integer default 1)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  total integer;
begin
  if random() < 0.02 then
    delete from pattern_private.counts where expires_at <= now() - interval '1 hour';
  end if;
  insert into pattern_private.counts as c (key, n, expires_at)
  values (p_key, p_by, now() + make_interval(secs => p_ttl_seconds))
  on conflict (key) do update set
    n = case when c.expires_at <= now() then excluded.n else c.n + excluded.n end,
    expires_at = case when c.expires_at <= now() then excluded.expires_at else c.expires_at end
  returning c.n into total;
  return total;
end;
$$;

revoke all on function public.pattern_count(text, integer, integer) from public, anon, authenticated;
grant execute on function public.pattern_count(text, integer, integer) to service_role;
