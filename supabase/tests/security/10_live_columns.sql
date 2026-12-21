-- Columns the live database has beyond the first migration (from src/integrations/supabase/types.ts).
alter table public.chat_sessions add column ip_address text, add column user_agent text,
  add column device_type text, add column city text, add column region text, add column country text;
insert into public.chat_sessions (session_id, answers, analysis, ip_address, city)
  values ('11111111-1111-4111-8111-111111111111', '{"name":"Maya"}', 'old read', '203.0.113.9', 'Delhi');
insert into public.chat_messages (session_id, role, content) values ('11111111-1111-4111-8111-111111111111', 'user', 'a private message');
