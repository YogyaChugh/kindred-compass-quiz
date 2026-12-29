# Pattern chat

A chat about someone's own dating life. After 6 to 10 of its questions it tells them the pattern
it sees, backed by their own words. It uses the original project's rules and Claude Haiku 5.5.
It is the site's main page and opens straight into the conversation.

## Try it on localhost

1. `npm install`
2. Copy `.env.example` to `.env.local` and put your OpenRouter key in it.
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
| Replies to tap | Under the opener only (see below) |
| Enough to go on | 2 answers of 4 words or more, or 20 words in all. Otherwise there is no pattern (see below) |
| Answer length | 500 characters |
| Chats per visitor | 3 a day (`PATTERN_CHATS_PER_DAY`) |
| Chats per internet address | 20 a day (`PATTERN_CHATS_PER_ADDRESS`), since phones on one network can share one |
| Requests per chat | 16 |
| Waiting for a reply | 32 seconds at most, a second try included. The page says so after 8 seconds and stops waiting at 40 |
| Insults aimed at the chat | One warning, then the chat ends (see below) |
| Coming back to a chat | For 7 days |
| Pattern emails | 2 per chat, 2 a day to one person (name+1@ counts as name@), 6 a day from one internet address, 300 a day in all |
| Spending, whole site | The daily limit you set on the OpenRouter key. This is the firm ceiling |

The limits don't use a database (saved chats, when switched on, are only written, never read back), so how firm each limit is differs:

- **Firm:** the OpenRouter key's daily limit, the 6 to 10 questions, and the answer length. The chat
  travels signed, so nobody can edit it to get more questions.
- **Holds for ordinary visitors:** 3 chats a day, kept in a signed cookie. Clearing cookies or using
  a private window gets around it.
- **Best effort:** requests per chat, chats per address and the email limits. They are counted in the
  memory of whichever copy of the server answers, and are forgotten when it restarts.

If someone gets past the last two, the worst they can do is use up that day's spending limit. The
chat then says it's full for today until midnight UTC. A firewall rule (below) slows them down.

## What is kept, and where

The conversation is kept in the visitor's own browser (`localStorage`, `src/lib/savedChat.ts`),
so they can close the page and carry on for up to 7 days. A chat that turned to someone's safety is
forgotten there straight away. The page sends the conversation with each message, signed so it can't
be edited. It is passed through OpenRouter to Claude to write the reply. If they ask for the email, the chat
is also passed through OpenRouter to a company hosting Gemma, the small model that writes it.

When the Supabase settings are in Vercel (`LEAD_STORE=supabase`, see `docs/lead-magnet.md`), the
chat is also saved by Meant2Bae, in the `kindred_compass_chats` table:

- The page asks the server first (`GET /api/pattern` answers `{ saves }`). If chats are saved, it
  shows this above the message box before they type: "This chat is saved by Meant2Bae to help us
  improve it. Leave out anything you'd rather not share, like full names." Only messages sent while
  that notice showed are saved (`noticed: true`).
- Each reply saves the chat so far: both sides in order, the latest reply, the pattern, how it
  stands (in_progress, pattern_given, finished, unclear, ended_insults or support), and when it
  started and was last updated. An email they give is added to the chat and to the emails table.
- A chat that ends on the safety check is saved too, with that message and the help reply, as
  status "support". What the visitor sees doesn't change.
- No IP address, location or device details are saved. The tables are private to the server.
- A save waits at most 0.8 seconds; a slow or broken database never stops or holds up a reply.

With no settings, nothing is saved and no notice shows.

## Two rules from the team (23 December)

- **Always a maybe.** The pattern and the reason behind it are worded as a guess, never as a diagnosis.
- **Only the person in the chat.** It won't analyse, judge or explain an ex or anyone else. It can
  still ask what the other person did, because that shows what the visitor was reacting to.
- **No sides.** It doesn't say who was right or to blame, also when asked to redo the pattern.

These are instructions to the AI in `api/_lib/pattern/rules.ts`. The server sends a reply back once if
it takes sides in English ("you weren't imagining it"), and leaves out quotes that judge someone else.
It doesn't check for the rest.

## Insults

- **Aimed at the chat:** the first one gets a calm request to stop, and the chat carries on. The next one
  ends the chat politely, with the New chat button. The AI writes both. If its goodbye still asks a question
  after a second try, the server's own goodbye goes out instead (`GOODBYE` in `turn.ts`).
- **Aimed at an ex, or just swearing:** part of the story, also when they tell what they said or wanted to
  say to that person. It should get no warning and never end the chat.

The AI decides who an insult is for, from the whole chat and in any language. There is no list of swear words.
The server counts the warning and ends the chat, and only counts an insult the AI puts down as aimed at the
chat (`insult_to` in `engine.ts`). The safety word check runs before any of this and is unchanged.

## How long a reply takes

Most take 2 to 7 seconds. Two things can make one longer: the AI company being slow, and the server sending a
reply back because it broke a rule. A stuck attempt is dropped after 10 seconds (15 for the pattern) and
started again, and everything together gets 32 seconds. Two slips are fixed on the spot instead of being sent back:
a second question in one message is cut, and a made-up quote is dropped when two real ones are left.

After 8 seconds the page says it's still thinking. If a reply never comes, what they typed goes back in the
box, and it is there again if they reload the page while waiting. Vercel's logs have one line for each reply
with the time it took and whether it was sent back, never what anyone said.

## Options only at the start

The opener has four topics to tap (`OPENER_OPTIONS` in `opener.ts`). They set where the chat starts and
say nothing about the pattern. Typing works just as well. After a tap the AI is told to ask what
actually happened, and a tapped reply is never quoted as their own words.

No other question has options. The AI has no way to send any, because people pick the nearest one
instead of saying it their own way. The only other buttons are "Yeah, that's me" and "Not really" under
the pattern. A question that offers answers in its wording ("was it him or you?") is sent back once.

## When someone doesn't know what to say

"idk" gets an easier open question from another angle (EASIER QUESTIONS in `rules.ts`), never the same one again.

A pattern needs something to go on: two answers of 4 words or more, or 20 words in all. "idk" and tapped
replies count for nothing. If there still isn't enough after question 10, or next to nothing after
question 6, the chat says so honestly, gives no pattern and offers a new chat. The numbers are
`storyWords`, `minStories` and `minWords` in `limits.ts`.

## Other languages

The AI answers in the visitor's language and writes the lines and buttons around the pattern in it too.
If those can't be used, the English ones show. The opening, the page's own buttons and the email stay in English.

## Saving the pattern

Once someone has their pattern they can save it as a text file, or have it emailed. Neither is
needed to see it. "Email it to me" appears only when a sender is set up in Vercel:
`MAIL_PROVIDER=gmail` with `GMAIL_EMAIL` and `GMAIL_APP_PASSWORD`, or `MAIL_PROVIDER=resend` with
`RESEND_API_KEY` and `MAIL_FROM`. The sender's own Sent folder or log will hold the emails, which
contain the pattern and advice drawn from the chat, but no quotes from it. When chats are saved, the address is kept too.

### What the email says

It doesn't repeat what they just read. After the pattern's name and one line on it, it has up to three parts
from their own chat: the moment to watch for, something to try on their own, and a question to think about.
Each has to work for someone who isn't seeing anyone, so it never asks them to text, call or meet a person.
Then links to coaching and a new chat.

A small open model, Gemma 4 26B, drafts the parts when someone asks for the email (`EMAIL_MODEL` in `ai.ts`,
the instructions in `emailDraft.ts`). It uses the same OpenRouter key as the chat, which stays on Haiku. Only
hosts that don't collect what they're sent are allowed. The server checks each part:

- It must rest on words they really typed. The quote is only checked, never shown.
- No names of other people, swearing, intimate words, links or phone numbers, no judging or taking sides, and
  nothing that repeats what was on their screen.
- The step is something they can do alone, and every part is in the language of the pattern.

A part that fails is sent back once, then left out. If neither the moment nor the step is left, or the AI
doesn't answer within 20 seconds, the plain email with the pattern goes out. So the email never waits on the
AI for longer than that, and never gets lost because of it. A chat that ended on the safety check offers no email.

It takes one more AI call per email asked for, two at most. At $0.04 to $0.15 per million tokens in and $0.22 to
$0.60 out (OpenRouter, December 2026), a thousand emails are estimated at under a dollar. The fixed lines are ours in English, Hinglish and Hindi. In other languages the AI writes them.

On a Vercel preview with no sender set up, "Email it to me" shows the email on the page and sends nothing.

## No made-up answers

If the AI breaks a rule it gets one more try, if there is time left. If it still can't back its read with real quotes,
or the AI can't be reached, the page says so. There is no canned result to fall back on.

If someone mentions suicide or self-harm the pattern check stops and they are pointed to help.
A word check on the server does this without relying on the AI.

## Going live

1. **OpenRouter:** add credits at https://openrouter.ai/settings/credits, then create a key with a
   credit limit that resets daily. A whole chat is estimated at about 1 cent, so $2 a day is roughly 200 chats.
2. **Vercel, Settings, Environment Variables:** add `OPENROUTER_API_KEY`, marked sensitive, for
   Production and Preview. Redeploy.
3. **Vercel, Firewall, Configure, New Rule:** if Request Path equals `/api/pattern`, then Rate Limit,
   fixed window, 600 seconds, 60 requests, by IP. The free plan includes one such rule. A whole chat
   is about 14 requests, and phones on one mobile network can share an address, so don't go much lower.

The chat stays off until the key is there. If the credits run out it says it isn't connected.
Changing the key ends chats that are under way, because the key also signs them. Set
`PATTERN_SECRET` (32 or more random characters) to avoid that.

Vercel's free Hobby plan is technically enough, but its terms allow only personal or non-commercial
use, so a business site needs Pro.

Answers go through OpenRouter to the company running Claude to get a reply, and to a company hosting Gemma
when someone asks for the email, so the privacy notice should say so before launch. OpenRouter doesn't keep prompts unless logging is turned on in its settings.
