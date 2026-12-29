# Kindred Compass

Meant2Bae's dating-pattern lead magnet. A visitor answers a few questions, gets a named
dating pattern, and can have it emailed to them.

## What's in it

| Path | What it is | Code |
| --- | --- | --- |
| `/` | The pattern chat: a short AI conversation that ends with the visitor's pattern | `src/pages/PatternChat.tsx`, `api/pattern.ts`, `api/_lib/pattern/` |
| `/v1`, `/v2`, `/v3` | The earlier tap-through quiz in three designs. `/v3` (Card) is the chosen one; `/quiz` goes there | `src/variants/`, `src/lib/quiz.ts`, `api/lead.ts` |
| `/versions` | A list of the three quiz designs | `src/pages/Versions.tsx` |
| `/chat` | The original Lovable chat. Off unless its own Supabase settings are there | `src/pages/Index.tsx`, `supabase/functions/` |

It is a Vite + React + TypeScript site with two Vercel functions in `api/`. Keys live only in
the functions' settings, never in the page.

## Run it

```bash
npm ci
cp .env.example .env.local   # fill in what you need; all of it is optional
npm run dev                  # the page; the api/ functions need `vercel dev` instead
npm test
```

## Put it live

1. Import the repo into a Vercel project. Vercel reads `vercel.json`, so leave the build
   settings as they are.
2. Make the tables: run `supabase/kindred_compass_emails.sql` in a Supabase project's SQL editor.
3. Add the settings in `.env.example` under Project → Settings → Environment Variables, then
   redeploy. With none set, the site still loads; each feature switches on with its settings.
4. Add the firewall rule in `docs/pattern-chat.md` ("Going live").

Nothing in the code is tied to one Vercel account, Supabase project or web address.

## More

- `docs/pattern-chat.md`: how the chat works, its limits, what is saved and going live.
- `docs/lead-magnet.md`: the quiz, the email step and the settings table.
- `docs/security.md`: the lock-down of the original chat's tables.
- `supabase/kindred_compass_emails.sql`: the two tables the site writes to. Safe to run again.

Saved chats are in the Supabase project's Table Editor, table `kindred_compass_chats`;
addresses are in `kindred_compass_emails`.
