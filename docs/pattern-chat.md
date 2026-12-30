# Pattern chat

A chat about someone's own dating life. After 6 to 10 of its questions it tells them the pattern
it sees, backed by their own words. It uses the original project's rules, a guide to finding patterns (see
"The guide") and Claude Haiku 5.5.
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
| Parts of their dating life | 3 before a pattern, 2 once it knows what they did with two people, none at question 10 (see "The guide") |
| Different people they dated | 2, or from question 7 one, once it has asked if there was anyone else. The read then says it is one story |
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
be edited. It is passed through OpenRouter to Claude to write the reply.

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

## The guide

`guide.ts` tells the AI how to find a pattern: what counts as one, how to look for it, where, what to leave alone when
it hurts, and what it may say at the end. It replaces the 134 ready-made patterns from the quiz
(`supabase/functions/analyze-patterns/patterns.ts`, still used by the quiz), which gave the AI conclusions to match
people to. The guide has no list of habits on purpose: the longer the list, the more likely a match by chance.

**The method is compare, don't collect.** One person and one real moment, then what the visitor did right then, then
the same kind of moment with someone else.

| Part of the guide | What it rests on |
| --- | --- |
| A pattern is a repeated move, not who they are | Across partners, how a relationship goes is only weakly the same (Johnson and Neyer 2019, 554 people, correlations of .04 to .31) |
| Compare the same moment with two people | Interview methods that read repeated themes across stories (Core Conflictual Relationship Theme) |
| Ask what happened, not why | People often can't say why (Nisbett and Wilson 1977) |
| Try to prove the guess wrong | Interviewers with a guess ask questions that confirm it, even when paid to be accurate (Snyder and Swann 1978) |
| Things that aren't theirs | In 54 first-hand accounts, only 20 were mainly about the writer's own move |
| Never the scene, never why they stayed | WHO guidance on listening to someone who has been hurt |
| A read that wouldn't fit just anyone | People accept vague, kind descriptions as accurate (the Barnum effect) |
| The server repeats what's been covered | Chat models lose the middle of longer chats (Laban 2025, 15 models) |

### What a read can rest on

The AI picks one (`basis` in `engine.ts`) after choosing its quotes and before writing the read:

- `repeats`: the same move with two people. The server checks that there are quotes of what the visitor did with each.
  If not, it's sent back once and the choice is taken away. If the second try fails too, nothing is shown and the
  visitor is asked to send their message again.
- `one_person`: the same move at two times with one person. Said as one story, not a habit.
- `varies`: nothing repeats.
- `not_theirs`: mostly what life or other people did.

At question 10 it can also say plainly that it doesn't see anything repeat (`unclear`), unless it knows what they did
with two people.

### What the server keeps track of

With each reply the AI lists the people so far and copies the visitor's own words for what they did with each
(`they_did`). Only words the visitor really typed are kept (`movesOf`). With each question it says which part of their
dating life it asks about (`area`) and whether it's about someone else (`about`). The limits are in `limits.ts`:

- At most 3 questions about one part, and never 3 in a row about one person (`maxPerArea`, `maxAreaInRow`). Asking the
  same thing about someone else is fine, because that is how a pattern shows.
- 3 parts before a read (`minAreas`), or 2 once it knows what they did with two people (`minAreasTwoPeople`). A part
  counts only if the answer said something.
- After 5 questions about one person it is told to ask about someone else (`otherPersonBy`), at most twice
  (`maxOtherPerson`), and never once they've said there is nobody.
- With one person, a read is possible from question 7 (`onePersonFrom`). With nobody named by question 5
  (`nobodyFrom`) it may end honestly: some people have nobody to tell about, and some only joke, advertise or test it.
- A reply that reads out ten words in a row of its instructions, or a name from its form, is refused (`leaks` in
  `engine.ts`). The instructions hold no secrets, and they are in this public repository anyway.
- "I don't want to talk about it" closes that subject for the rest of the chat (`LEAVE_IT`; English, Hinglish and
  Hindi). It is a note to the AI, not a check on its question, but that answer can't be quoted.

What it can't check: whether two moments really are the same kind, and whether the AI's labels are right. The server
knows the words are the visitor's, not that the AI understood them.

## When it asks more, and when it moves on

From the team's test on 28 December: the chat kept asking how they felt in other words, even after "I don't know".

- **Two questions about one moment.** One to open it and one that takes the story forward. Then it goes to another
  person, another time or how something started.
- **Feelings are one question, however it's worded.** "How did that feel?", "What was going through your head?" and
  "Why do you think you did that?" count as the same. At most twice a chat (`maxFeelings` in `limits.ts`), about two
  different moments, never two questions in a row.
- **"I don't know" is an answer.** The chat leaves that moment. If the question was about feelings, it doesn't ask
  about feelings again in that chat. "i dont know how i felt" and "pata nahi kaisa laga" count too.
- **"You already asked me that"** gets a short sorry and something new.

The AI is told this in WHEN TO ASK MORE, AND WHEN TO MOVE ON in `rules.ts`, and before each question the server tells
it what's off limits now (`mustMoveOn` and `noMoreFeelings` in `engine.ts`). The AI also says with each question
whether it asks for facts or feelings and whether it stays on the same moment. A question that breaks the rule, or
repeats an earlier one in other words (`sameAsk`), is sent back once. If the second try breaks it too, that one goes out, because a
repeat is better than no reply. The wording checks know English, Hinglish and Hindi. For other languages they rely on
what the AI says about its own question.

## Other languages

The AI answers in the visitor's language and writes the lines and buttons around the pattern in it too.
If those can't be used, the English ones show. The opening, the page's own buttons and the email stay in English.

## Saving the pattern

Once someone has their pattern they can save it as a text file, or have it emailed. Neither is
needed to see it. "Email it to me" appears only when a sender is set up in Vercel:
`MAIL_PROVIDER=gmail` with `GMAIL_EMAIL` and `GMAIL_APP_PASSWORD`, or `MAIL_PROVIDER=resend` with
`RESEND_API_KEY` and `MAIL_FROM`. The sender's own Sent folder or log will hold the emails, which
contain the pattern but no quotes from the chat. When chats are saved, the address is kept too.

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

Answers go through OpenRouter to the company running Claude to get a reply, so the privacy notice
should say so before launch. OpenRouter doesn't keep prompts unless logging is turned on in its settings.
