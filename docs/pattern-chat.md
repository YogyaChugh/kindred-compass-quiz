# Pattern chat

A chat about someone's own dating life. After 6 to 10 of its questions it tells them the pattern
it sees, backed by their own words, or says plainly that nothing repeats. It runs on Claude Haiku 5.5, one call
per message, and gives it one small job at a time (see "One small job at a time").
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
| Asking for the same missing thing | Twice, or once if they said "I don't know" or asked to leave it |
| Asking if there was anyone else | Twice |
| Quotes behind a read | At least 2, checked word for word against their answers |
| After the read | They can send 4 more messages. A correction goes into the same pattern, and there is never a second one |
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

These are instructions to the AI in `CORE`, in `api/_lib/pattern/rules.ts`. The server sends a reply back once if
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
reply back because it broke a rule. A stuck attempt is dropped after 10 seconds (20 for the ending, which the AI thinks harder about) and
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

"idk" gets a smaller, easier open question, never the same one again.

A pattern needs something to go on: two answers of 4 words or more, or 20 words in all. "idk" and tapped
replies count for nothing. If there still isn't enough after question 10, or next to nothing after
question 6, the chat says so honestly, gives no pattern and offers a new chat. The numbers are
`storyWords`, `minStories` and `minWords` in `limits.ts`.

## One small job at a time

The first version sent the AI every rule with every message, about 30,000 letters. On real Haiku that went badly
(31 December, 8 made-up visitors): it was made to name a pattern even when there was none, and it left the main story
too early. So now the server decides what the chat still needs, and the AI gets only what this one message takes.

| What the AI reads | Where | How long |
| --- | --- | --- |
| Who it is, how it sounds, what it never does, how to fill in the form | `CORE` in `rules.ts`, with every message | About 6,000 letters |
| Its notes, the one thing to ask for, how to ask it, and a few examples of just that | `directive` in `engine.ts`, `HOW_TO_ASK` and `ASK` in `cards.ts` | About 2,000 letters |
| At the end: its notes, the two kinds of ending and four examples | `END` in `cards.ts` | About 4,000 letters |
| After the ending: how to take a correction | `AFTER` in `cards.ts` | About 1,000 letters |

The note for this message goes last, after what the visitor typed, in an `<app_note>` tag. Nothing a visitor types can
carry that tag.

### What it asks, and in what order

`missing` in `engine.ts` works it out from the notes:

1. **person:** one person, and one real time with them. The first one they bring up comes first, because that is most
   often the one that matters.
2. **did:** what the visitor did then.
3. **before:** what was going on just before.
4. **other:** the same kind of moment with someone else. If there is no one else, another time with the same person.
5. **different:** who it went differently with. Only while it is too early to end.

The AI gets the first two things that are missing, because their latest message may just have answered the first.

### The notes

With each reply the AI updates its notes (`people`): who, what was going on (`going_on`), what the visitor did in their
own words (`they_did`), and `leave` for someone who hurt, scared or controlled them, has died, or is off limits. The
server checks them and shows them back next time (`notesOf`):

- Only words the visitor really typed count as what they did, and one sentence counts for one person.
- Nobody and nothing is dropped because the AI forgot to list it again.
- Someone marked `leave` stays that way. They are never asked about again, their words aren't shown to the AI at the
  ending, and quotes about them can't carry a pattern.

### The ending

From question 6, once the notes hold what they did twice, or at question 10. The AI thinks harder about this one message
(effort `high`). It may always choose either:

- `read`: the same thing twice. `repeats` with two people, or `one_person` twice with the same one, said as one story.
  The server checks that its quotes cover two moments in the notes. If not, that choice is taken away for the second try.
- `nothing`: nothing repeats, said plainly, with no name and no tip. The chat stays open for 4 more messages.

`unclear` is for someone who told next to nothing, and ends the chat.

What the server can't check: whether two moments really are the same kind, whether what was going on is noted right, and
whether the AI spotted that someone was hurting them.

### What it rests on

| Choice | Why |
| --- | --- |
| A short core and one card at a time | Anthropic's advice for skills is to load only the part needed now. Small models follow fewer rules the more they get, and lose more over many turns (arXiv 2507.11538, 2603.01423) |
| The server picks the move, the AI finds the words | Telling a small model which move to make raised how often it kept to it from 64% to 81% (StoryMI, ACL Findings 2026, simulated chats) |
| No ending before both moments are there | Models that answer too early do worse (arXiv 2505.06120, appendix F) |
| Examples instead of long lists of rules | Anthropic's guidance on context |
| A pattern is a repeated move, not who they are | Across partners, how a relationship goes is only weakly the same (Johnson and Neyer 2019) |
| Compare the same moment twice | Interview methods that read repeated themes across stories (Core Conflictual Relationship Theme) |
| Ask what happened, not why | People often can't say why (Nisbett and Wilson 1977) |
| Never the scene, never why they stayed | WHO guidance on listening to someone who has been hurt |

The examples in `cards.ts` must never use the made-up visitors we test with, or a test only shows that the AI can copy.

A reply that reads out ten words in a row of its instructions, or a name from its form, is refused (`leaks` in
`engine.ts`). The instructions hold no secrets, and they are in this public repository anyway.

## Not asking the same thing again

From the team's test on 28 December: the chat kept asking how they felt in other words, even after "I don't know".

- **Feelings are one question, however it's worded.** "How did that feel?", "What was going through your head?" and
  "Why do you think you did that?" count as the same. At most twice a chat (`maxFeelings` in `limits.ts`), and never two
  questions in a row.
- **"I don't know" is an answer.** The chat doesn't ask for that again. If the question was about feelings, it doesn't ask
  about feelings again in that chat. "i dont know how i felt" and "pata nahi kaisa laga" count too.
- **"You already asked me that"** gets a short sorry and something new.
- **"I don't want to talk about it"** closes that subject for the rest of the chat (`LEAVE_IT`; English, Hinglish and
  Hindi). It is a note to the AI, not a check on its question, but that answer can't be quoted.

A question that asks about feelings when it shouldn't, or repeats an earlier one in other words (`sameAsk`), is sent back
once. If the second try breaks it too, that one goes out, because a repeat is better than no reply. The wording checks
know English, Hinglish and Hindi. For other languages they rely on what the AI says about its own question (`asks`).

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
