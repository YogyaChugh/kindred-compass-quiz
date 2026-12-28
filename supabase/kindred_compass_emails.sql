-- Kindred Compass: the one table for emails from the quiz and the pattern chat.
-- Paste this whole block into the SQL editor of the Supabase project you choose and run it.
-- It makes only this table and touches nothing else. Running it again changes nothing.
--
-- Only the site's server writes here, with the project's service role key. Visitors,
-- the public (anon) key and signed-in users can't read, add or change anything.
-- People gave their address to get their read emailed. There's no marketing opt-in,
-- so don't use these rows for newsletters.

create table if not exists public.kindred_compass_emails (
  id uuid primary key default gen_random_uuid(),
  email text not null unique
    check (email = lower(email) and char_length(email) <= 254 and email like '%_@_%._%'),
  source text not null check (source in ('quiz', 'chat')),
  variant text check (variant is null or variant in ('v1', 'v2', 'v3')),
  pattern_key text check (pattern_key is null or char_length(pattern_key) <= 120),
  pattern_name text check (pattern_name is null or char_length(pattern_name) <= 80),
  answers jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

alter table public.kindred_compass_emails enable row level security;
revoke all on public.kindred_compass_emails from anon, authenticated;
grant select, insert, update on public.kindred_compass_emails to service_role;
-- No policies on purpose: with row level security on and no rules, only the service role gets in.
