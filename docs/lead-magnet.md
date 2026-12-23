# Pattern quiz: versions, email step and logic

## Versions

All three use the same questions, results and email step (`src/lib/useQuiz.ts`,
`src/lib/useEmailUnlock.ts`). Only the design differs.

| Path | Name | What makes it different |
| --- | --- | --- |
| `/v1` | Editorial | Paper and big serif type. One line per screen, answers as a plain numbered list, result as a pull quote. |
| `/v2` | Conversation | A short text thread. Meant2Bae asks, you tap replies, the result arrives as a message and the email goes in the reply box. |
| `/v3` | Card | Same-size answer tiles, one question at a time. The pattern and what it means show together on one wine card, with the email box right under it. Chosen on Dec 23 and shown at `/` too, in the colours of the design before the versions. |

`/` is the Card design. `/versions` lists the three. `/quiz` goes to `/`. `/chat` is the original AI chat, switched off on previews.

There is no tick box. The email is asked for only to send the visitor their read, so it
must not be used for newsletters or marketing.

## Email step

The page posts to `/api/lead` (`api/lead.ts`), a Vercel function on the same site. A valid
email shows the full read on screen straight away. The server then does two separate things,
each switched on by server settings in Vercel (Project → Settings → Environment Variables).
Keys never go in the page or the repo.

| Step | Settings | Without them |
| --- | --- | --- |
| Keep the email in Supabase | `LEAD_STORE=supabase`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `LEADS_TABLE` (default `leads`) | Not saved |
| Email the read from Gmail | `MAIL_PROVIDER=gmail`, `GMAIL_EMAIL` (the sending address), `GMAIL_APP_PASSWORD` (a Google app password, not the account password), `MAIL_FROM_NAME` (optional, default "Teja from Meant2Bae"), `MAIL_REPLY_TO` (optional) | Not sent |
| Links in the email | `SITE_URL` (optional, defaults to the site's own address) | |

With neither set, the endpoint answers 503 and the page says the email wasn't saved and
nothing was sent. The page says "We've emailed you a copy" only when the server reports a send.

The table the function writes to is in
`supabase/migrations/20261221120000_lock_down_chat_tables_and_add_leads.sql` (`leads`: email,
variant, pattern_key, pattern_name, answers, created_at; no visitor access). It is not applied
to any live database.

The email itself is built in `api/_lib/readEmail.ts` from the answers, worked out again on the
server, so no text from the visitor's request goes into it. Gmail is sent through
smtp.gmail.com on port 465 by a small sender in `api/_lib/smtp.ts`, with no extra package.
`MAIL_PROVIDER=resend` (`RESEND_API_KEY`, `MAIL_FROM`) also works; other providers go in
`pickMailer` in `api/_lib/destinations.ts`. Gmail accounts have a daily sending cap.

Still to do before real traffic: a send limit per email and per visitor, since anyone can type
someone else's address.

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
