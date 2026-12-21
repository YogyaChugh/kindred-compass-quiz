# Quiz lead magnet

What this branch adds:

- `/quiz`: a tap-only quiz of 3 or 4 questions built on the 134-rule set in
  `supabase/functions/analyze-patterns/patterns.ts`. No AI call, so no cost per visitor.
- A result page: pattern name and first line free, the rest unlocked with an email and a consent tick.
- A shareable pattern card (copy share text) and an early-access waitlist with a personal
  invite link (`/quiz?ref=<code>`). The landing page now leads with the quiz; the chat stays as
  "Or talk it through in a chat".

Where emails go: by default `src/lib/leadStore.ts` keeps them in the visitor's own browser, so
nothing reaches Supabase. With `VITE_LEAD_STORE=supabase` they go to the `capture-lead` function
and the private `leads` table. See `docs/security.md` for the access rules and how to apply them.

Still to do before launch:

1. Send the full read by email (none is sent today) and add the unsubscribe link the form promises.
2. If invites should move people up the list, count `referred_by` on the server.
3. Add rate limiting on `capture-lead` (for example by IP at the edge) if bots get past the honeypot.

Drafts to review: question wording, the 12 pattern names in `src/lib/quiz.ts`, and the four rule
lines that use clinical labels ("avoidance pattern", "perfectionism", "paradox of choice",
"anxious-avoidant cycles").
