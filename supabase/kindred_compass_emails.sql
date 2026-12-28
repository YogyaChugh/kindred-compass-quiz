-- Kindred Compass: emails from the quiz and the pattern chat, and the pattern chats themselves.
-- Paste this whole block into the SQL editor of the Supabase project you choose and run it.
-- It makes only these two tables and touches nothing else. Running it again, or after the
-- earlier version of this file, is safe.
--
-- Only the site's server writes here, with the project's service role key. Visitors, the
-- public (anon) key and signed-in users can't read, add or change anything. No IP address,
-- location or device details are stored.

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
-- The pattern chat an address last came from, if any.
alter table public.kindred_compass_emails add column if not exists last_chat_id uuid;

-- One row per pattern chat, saved as it goes, only after the page told the visitor so.
-- messages: both sides in order, as [{"from": "meant2bae" | "visitor", "text": "..."}].
-- A message that set off the safety check is never saved; status says the chat ended there.
create table if not exists public.kindred_compass_chats (
  id uuid primary key,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status text not null default 'in_progress'
    check (status in ('in_progress', 'pattern_given', 'finished', 'unclear', 'ended_insults', 'support')),
  messages jsonb not null default '[]'::jsonb,
  last_reply text check (last_reply is null or char_length(last_reply) <= 8000),
  pattern_name text check (pattern_name is null or char_length(pattern_name) <= 80),
  pattern jsonb,
  email text check (email is null or (email = lower(email) and char_length(email) <= 254))
);

alter table public.kindred_compass_emails enable row level security;
alter table public.kindred_compass_chats enable row level security;
revoke all on public.kindred_compass_emails from anon, authenticated;
revoke all on public.kindred_compass_chats from anon, authenticated;
grant select, insert, update on public.kindred_compass_emails to service_role;
grant select, insert, update on public.kindred_compass_chats to service_role;
-- No policies on purpose: with row level security on and no rules, only the service role gets in.
