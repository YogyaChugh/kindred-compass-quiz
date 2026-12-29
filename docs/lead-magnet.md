# Pattern quiz: versions, email step and logic

## Versions

All three use the same questions, results and email step (`src/lib/useQuiz.ts`,
`src/lib/useEmailUnlock.ts`). Only the design differs.

| Path | Name | What makes it different |
| --- | --- | --- |
| `/v1` | Editorial | Paper and big serif type. One line per screen, answers as a plain numbered list, result as a pull quote. |
| `/v2` | Conversation | A short text thread. Meant2Bae asks, you tap replies, the result arrives as a message and the email goes in the reply box. |
| `/v3` | Card | Same-size answer tiles, one question at a time. The pattern and what it means show together on one wine card, with the email box right under it. Chosen on Dec 23, in the colours of the design before the versions. |

`/` is the pattern chat (see `docs/pattern-chat.md`); the Card quiz is at `/v3`. `/versions` lists the three. `/quiz` goes to `/v3`. `/chat` is the original AI chat, switched off unless its own Supabase settings are there.

There is no tick box. The email is asked for only to send the visitor their read, so it
must not be used for newsletters or marketing.

## Email step

Both the pattern chat (home page, `/api/pattern`) and the quiz (`/api/lead`) use the same two
server steps, each switched on by settings in Vercel (Project → Settings → Environment
Variables). Keys never go in the page or the repo. With no settings the site works as before:
the chat shows no "Email it to me" and no notice that it's saved, and the quiz shows the read and
says nothing was saved or sent.

### 1. Make the tables (once)

Paste `supabase/kindred_compass_emails.sql` into the SQL editor of the Supabase project you
choose and run it. It makes only `kindred_compass_emails` and `kindred_compass_chats` and touches
nothing else; running it again, or after its earlier version, is safe. Visitors and the public
key can't read or change them; only the server, with the service role key, writes.

One email row per address. A repeat address, from the quiz or the chat, keeps its first date and
takes the newest pattern (`last_seen_at` moves, `last_chat_id` points at the chat). The pattern
chat itself is saved as it goes, once the page has told the visitor so; see
`docs/pattern-chat.md`. If saving fails, the email and the chat still work.

### 2. Settings in Vercel

| Name | What goes in it | Secret |
| --- | --- | --- |
| `MAIL_PROVIDER` | `gmail` | No |
| `GMAIL_EMAIL` | the Gmail address the readiness quiz sends from | No |
| `GMAIL_APP_PASSWORD` | a Google app password for that account (https://myaccount.google.com/apppasswords; needs 2-Step Verification, and some work accounts don't offer it). Not the normal password | Yes |
| `MAIL_FROM_NAME` | optional; default "Teja from Meant2Bae" | No |
| `MAIL_REPLY_TO` | optional; where replies should go | No |
| `LEAD_STORE` | `supabase` | No |
| `SUPABASE_URL` | the project's URL, `https://<project>.supabase.co` (Project Settings → Data API, or the Connect button) | No |
| `SUPABASE_SECRET_KEY` | a secret key, `sb_secret_...` (Project Settings → API Keys → Secret keys). Server only, never in the page. The older `SUPABASE_SERVICE_ROLE_KEY` still works | Yes |
| `LEADS_TABLE`, `CHATS_TABLE` | optional; only if you named the tables something else | No |
| `SITE_URL` | optional; the site's address for links in emails, defaults to the site itself | No |

Set them for Production, then redeploy (Deployments → the latest → Redeploy) so the functions
pick them up. With only the mail settings, emails go out but nothing is kept; with only the
Supabase settings, chats and quiz addresses are kept but nothing is sent and the chat offers no
email.

The quiz email is built in `api/_lib/readEmail.ts` and the chat's in `api/_lib/pattern/email.ts`,
both from text worked out on the server. Gmail goes through smtp.gmail.com on port 465
(`api/_lib/smtp.ts`, no extra package). Gmail accounts have a daily sending cap. The chat limits
how often one address, one visitor and the whole site can be emailed; the quiz doesn't yet.

## How answers lead to a result

The rules come from the original repo's `supabase/functions/analyze-patterns/patterns.ts`
(134 rules, generated from `dpc_master.xlsx`). The original app never called them; the quiz
now looks its result up there.

1. **Where are you at with dating?** Five options. Not used to pick the result.
2. **When it doesn't work out, what usually happens?** Picks the branch: A1 (I lose interest),
   A2 (I like them more), A3 (it fizzles).
3. **What's behind it?** Three to five options per branch (12 in all). Sets the pattern name.
4. **A detail question** for some answers to 3. Others end after three questions.

The answers to 2–4 are matched against the start of each rule's path. A rule's path is
2 to 6 levels deep, so a quiz ending can match more than one rule.

- 46 possible quiz endings, each lands on a result.
- 31 of them match exactly one rule.
- 15 match several (up to 30, for "no spark / no physical pull"). The quiz shows the first
  match, or a chosen one where `PREFERRED_RULE` in `src/lib/quiz.ts` names it.
- So 46 of the 134 rules can ever be shown, and 88 never are.

Missing: the questions for levels 5 and 6 of the rule set (the "Pattern Checker Sequence v2"
tree they came from isn't in the repo), and the 12 pattern names, which are drafts. The
result text itself is the rule set's, unchanged.
