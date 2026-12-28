-- Security fix for the chat tables, and a private table for quiz emails.
--
-- Before: anonymous visitors (anyone holding the public key that ships in the page)
-- could SELECT every row of chat_sessions and chat_messages, and UPDATE any session.
-- That exposed every conversation, name and stored IP address and city.
--
-- After:
--   * Visitors can only INSERT: a new session (its id and nothing else) and new
--     user/assistant messages of up to 4,000 characters. No reading, editing or deleting.
--   * Answers, the final read and the completion time are written by the
--     update-session Edge Function with the service role.
--   * Emails are kept in a separate table, see supabase/kindred_compass_emails.sql.
-- Existing rows are left as they are. See docs/security.md for the optional clean-up.

-- 1. Chat sessions and messages: drop the open rules.
drop policy if exists "Allow anonymous insert on chat_sessions" on public.chat_sessions;
drop policy if exists "Allow anonymous select on chat_sessions" on public.chat_sessions;
drop policy if exists "Allow anonymous update on chat_sessions" on public.chat_sessions;
drop policy if exists "Allow anonymous insert on chat_messages" on public.chat_messages;
drop policy if exists "Allow anonymous select on chat_messages" on public.chat_messages;

alter table public.chat_sessions enable row level security;
alter table public.chat_messages enable row level security;

-- Table privileges: visitors keep INSERT on the few columns the browser writes, nothing else.
revoke all on public.chat_sessions from anon, authenticated;
revoke all on public.chat_messages from anon, authenticated;
grant insert (session_id) on public.chat_sessions to anon, authenticated;
grant insert (session_id, role, content, message_type) on public.chat_messages to anon, authenticated;

create policy "Visitors can start a session" on public.chat_sessions
  for insert to anon, authenticated
  with check (char_length(session_id) between 8 and 64);

create policy "Visitors can add chat messages" on public.chat_messages
  for insert to anon, authenticated
  with check (
    role in ('user', 'assistant')
    and char_length(content) between 1 and 4000
    and coalesce(message_type, 'text') in ('text', 'analysis', 'mcq-response')
  );

-- Size limits for any path (checked on new rows only, existing rows untouched).
alter table public.chat_messages
  add constraint chat_messages_content_length check (char_length(content) <= 4000) not valid;
alter table public.chat_sessions
  add constraint chat_sessions_analysis_length check (analysis is null or char_length(analysis) <= 4000) not valid;

-- 2. Emails from the quiz and the pattern chat now live in their own table, made by
--    supabase/kindred_compass_emails.sql, so this migration no longer makes one.
