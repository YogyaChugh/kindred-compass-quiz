# Quiz lead magnet (local build)

What this branch adds:

- `/quiz`: a tap-only quiz of 3 or 4 questions built on the 134-rule set in
  `supabase/functions/analyze-patterns/patterns.ts`. No AI call, so no cost per visitor.
- A result page: pattern name and first line free, the rest unlocked with an email and a consent tick.
- A shareable pattern card (copy share text) and an early-access waitlist with a personal
  invite link (`/quiz?ref=<code>`). The landing page now leads with the quiz; the chat stays as
  "Or talk it through in a chat".

Where emails go: `src/lib/leadStore.ts` keeps them in the visitor's own browser for now.
Nothing reaches Supabase. Before launch:

1. Add the `leads` table from `docs/leads-table.sql` (insert-only for visitors).
2. Swap `leadStore` for a Supabase insert, and move the quiz-to-waitlist update into a server function.
3. Close the open select and update rules on `chat_sessions` and `chat_messages`, which today let
   anyone with the page's public key read every chat, IP address and city.
4. Send the full read by email (none is sent today) and add the unsubscribe link the form promises.
5. If invites should move people up the list, count `referred_by` on the server.

Drafts to review: question wording, the 12 pattern names in `src/lib/quiz.ts`, and the four rule
lines that use clinical labels ("avoidance pattern", "perfectionism", "paradox of choice",
"anxious-avoidant cycles").
