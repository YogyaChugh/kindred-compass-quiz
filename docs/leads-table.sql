-- Draft only: not applied anywhere. Review before adding it as a migration.
-- A table for quiz and waitlist emails that visitors can add to but never read.
-- Unlike chat_sessions and chat_messages today, there is no select or update rule
-- for anonymous visitors, so the public key in the page cannot list emails.

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  source text not null check (source in ('quiz', 'waitlist')),
  consent boolean not null check (consent),
  pattern_key text,
  pattern_name text,
  dating_status text,
  answers jsonb default '[]'::jsonb,
  referral_code text not null unique,
  referred_by text,
  created_at timestamptz not null default now()
);

create unique index leads_email_idx on public.leads (lower(email));

alter table public.leads enable row level security;

-- Visitors can only insert. Reading, editing and exporting go through the
-- service role (dashboard or a server function), never the public key.
create policy "Anyone can add a lead" on public.leads
  for insert to anon with check (consent);

-- Moving an existing email from 'quiz' to 'waitlist' needs a server function
-- (service role), because anonymous visitors have no update rule here.
