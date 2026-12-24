# Pattern chat

A chat about someone's own dating life. After 6 to 10 of its questions it tells them the pattern
it sees, backed by their own words. It uses the original project's rules and Claude Haiku 5.5.
It is the site's main page and opens straight into the conversation.

## Try it on localhost

1. `npm install`
2. Copy `.env.example` to `.env.local` and put your Anthropic API key in it.
3. `npm run dev`, then open http://localhost:8080

The dev server only answers chat requests from the same computer.

## Caps

All in `api/_lib/pattern/limits.ts` and enforced by the server.

| Cap | Value |
| --- | --- |
| Questions before a read | 6 at least, 10 at most, counting the opener. Visitors never see the count |
| Different people they dated | 2 before question 10. At 10 the read is given anyway and the AI is told to call it an early read |
| Quotes behind a read | At least 2, checked word for word against their answers |
| After the read | They can send 4 more messages, and the read can be corrected once |
| Answer length | 500 characters |
| Chats per visitor | 3 a day (`PATTERN_CHATS_PER_DAY`) |
| Chats per internet address | 20 a day (`PATTERN_CHATS_PER_ADDRESS`), since phones on one network can share one |
| Requests per chat | 16 |
| Coming back to a chat | For 7 days |
| Pattern emails | 2 per chat, 2 a day to one address, 6 a day from one internet address, 300 a day in all |
| AI calls, whole site | 2,000 a day (`PATTERN_AI_CALLS_PER_DAY`) |

The visitor limit uses a cookie, so clearing cookies gets around it. The address and whole-site
limits are the backstop.

## What is kept, and where

The conversation is kept only in the visitor's own browser (`localStorage`, `src/lib/savedChat.ts`),
so they can close the page and carry on for up to 7 days. A chat that turned to someone's safety is
forgotten straight away. The page sends the conversation with each message, signed so it can't be
edited, and the server forgets it once it has replied. It is passed to Claude to write the reply.

Supabase holds counts under random ids and one-way fingerprints, which disappear by themselves, and
the addresses of people who ticked "Meant2Bae can email me now and then". Nothing anyone said.

## Saving the pattern

Once someone has their pattern they can save it as a text file, or have it emailed. Neither is
needed to see it. "Email it to me" appears only when a sender is set up in Vercel:
`MAIL_PROVIDER=gmail` with `GMAIL_EMAIL` and `GMAIL_APP_PASSWORD`, or `MAIL_PROVIDER=resend` with
`RESEND_API_KEY` and `MAIL_FROM`. The sender's own Sent folder or log will hold the emails, which
contain the pattern but no quotes from the chat.

## No made-up answers

If the AI breaks a rule it gets one more try. If it still can't back its read with real quotes,
or the AI can't be reached, the page says so. There is no canned result to fall back on.

If someone mentions suicide or self-harm the pattern check stops and they are pointed to help.
A word check on the server does this without relying on the AI.

## Going live

No keys to create or copy.

1. In the Supabase project's SQL editor, run
   `supabase/migrations/20261224060000_pattern_chat_limits.sql` and
   `20261224070000_pattern_chat_emails.sql`. They add the counters for the daily limits and the
   email list, which only the server can use. Vercel runs many copies of the server, so limits
   counted in memory would limit nobody.
2. In Vercel, add the Supabase integration and link that Supabase project to this one, for
   Production and Preview. It fills in `SUPABASE_URL` and the secret key. The secret that signs
   each chat is made from that key.
3. In Vercel's AI Gateway, buy credits. Claude Haiku 5.5 is not on the gateway's free tier.
4. Redeploy, so the site picks up the settings.

Vercel's free Hobby plan is technically enough, but its terms allow only personal or
non-commercial use, so a business site needs Pro.

The chat stays off until Supabase is connected. If the credits run out it says it isn't
connected. A budget in AI Gateway is a second ceiling on the bill, on top of the daily AI call limit.

Optional: `ANTHROPIC_API_KEY` uses an Anthropic account instead of the gateway, and
`PATTERN_SECRET` (32 or more random characters) replaces the signing secret.

Nothing a visitor types is stored by this site. Answers go through Vercel to the company running
Claude to get a reply, so the privacy notice should say so before launch.
