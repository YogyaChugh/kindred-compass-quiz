# Security fix: chat data and quiz emails

## The problem today

The first migration gives anonymous visitors `select` on `chat_sessions` and `chat_messages`
and `update` on `chat_sessions`. The anonymous key ships inside the web page, so anyone could
list every conversation, every name typed into the chat, and the IP address, city, region and
country that `collect-metadata` saved, and could rewrite any session's answers or final read.

## What this branch changes

| Area | Before | After |
| --- | --- | --- |
| Chat sessions | Visitors could read all rows and edit any row | Visitors can only insert a new session id; no read, edit or delete |
| Chat messages | Visitors could read all rows | Visitors can only insert user or assistant messages up to 4,000 characters |
| Final read, answers, completion | Written from the browser | Written by the new `update-session` function (service role); the final read can be written once |
| Emails, and pattern chats | Not collected | Own tables, `kindred_compass_emails` and `kindred_compass_chats` (`supabase/kindred_compass_emails.sql`), RLS on, no visitor rules; only the site's `/api/lead` and `/api/pattern` write, with the service role key. Chats are saved only after the page tells the visitor so |
| Visitor metadata | Raw IP saved; city looked up over plain HTTP from ip-api.com | Only device type and user agent; no IP stored, no outside lookup |
| AI chat input | Any roles and any length passed to Gemini | Only user and assistant turns, 40 messages and 2,000 characters each at most; name and status checked |
| Bots on the email form | Nothing | Hidden honeypot field, refused by the server |
| Page copy | "Private & ephemeral" | "Anonymous, no sign-up" |

Migration: `supabase/migrations/20261221120000_lock_down_chat_tables_and_add_leads.sql`.
It leaves existing rows as they are.

## How it was checked

- `supabase/tests/security/run.sh` loads today's rules and the fixed rules into a throwaway
  local Postgres 16, with Supabase-style `anon` and `service_role` roles, and tries each action.
  Today's rules let a visitor read and edit everything; after the fix all 15 checks pass.
- `npm test` covers the input checks in `supabase/functions/_shared/validation.ts`.
- The Edge Functions were syntax-checked but not run under Deno.

## Applying it to the live project (not done)

Order matters: the old page writes sessions directly, so the functions and new page go out
before the migration closes the old route.

1. Try it on a staging copy of the Supabase project first, and run `run.sh` against a local copy.
2. Deploy the functions: `supabase functions deploy chat-flow collect-metadata update-session capture-lead`.
3. Deploy the web app built from this branch, with `VITE_LEAD_STORE=supabase` to send emails to `capture-lead`.
4. Apply the migration: `supabase db push`, or paste the migration into the SQL editor.
5. Check from outside: a request to `/rest/v1/chat_messages?select=*` with the anonymous key
   should now be refused.
6. If Lovable manages this backend, check how it deploys functions and migrations before step 2,
   so its own sync doesn't undo or skip these changes.

## Optional clean-up (deletes data, so it's your call)

The fix stops new IP addresses being saved but keeps the ones already stored. To remove them:

```sql
update public.chat_sessions set ip_address = null, city = null, region = null;
```

Because the old rules let anyone read the tables, it's worth checking the Supabase API logs
for unexpected `select` traffic on `chat_messages` and `chat_sessions`.
