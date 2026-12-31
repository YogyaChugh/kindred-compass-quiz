/**
 * The cards: what the AI has to do right now, and nothing about the rest of the chat. engine.ts picks
 * one from what is still missing and puts the notes on it. Where each part comes from is in
 * docs/pattern-chat.md, "One small job at a time".
 *
 * The people in the examples are made up, and are not among the visitors used for testing
 * (the claude/haiku-test branch). Keep it that way, or a test only shows that the AI can copy.
 */

/** What a question can be after. The AI says which one it asks for, so the server knows what it has tried. */
export const NEEDS = ["person", "did", "before", "other", "different"] as const;
export type Need = (typeof NEEDS)[number];

/** Goes with every question. */
export const HOW_TO_ASK = `First a few words back to the particular thing they just said. Then one question, one question mark, under 220 characters in all.
Ask it open, about something that happened. Never how they felt or why they did it, unless they are telling you already. Never suggest an answer: no "was it this or that?", no examples of what they might say. If they are short, ask smaller.
Never say what you think the pattern is yet.
If they've just told you something that hurt: one short human line, and that they can say more or leave it. Never ask for the scene, for details, why they stayed or why they didn't see it. If that person hurt, scared or controlled them, don't ask what they did back. Ask who was easier to be with. After a death, never compare and never ask if it's too soon.
about: "someone_else" if this asks about another person than your last question did, "same_person" if not, "them" if it's about nobody in particular.
asks_for: person, did, before, other or different, from the list above.
asks: "feelings" if it asks how they felt, what they thought, what was hardest or why. Otherwise "facts".`;

/** How a question for each missing thing can sound. Only the ones on the list are sent. */
export const ASK: Record<Need, string> = {
  person: `person, like:
"idk its been dry" You: "Ha, dry spell. Who was the last one you actually liked?"
"i always end up alone" You: "Okay, let's take one real time. Who was the last person, and what happened?"
"we were together since college. over now" You: "That's a long time to come out of. Tell me about one time it got hard between you two."`,
  did: `did, like:
"he said he wanted to meet my parents" You: "Big one. What did you say to that?"
"she kept bringing up moving in" You: "And when she brought it up, what did you do?"
"usne pucha hum kya hain" You: "Achha, seedha sawaal. Tumne kya bola?"`,
  before: `before, like:
"i left the party without telling him" You: "Just like that, huh. What happened right before you left?"
"i deleted the chat" You: "Whole chat gone. What had just happened?"
"phir maine baat hi badal di" You: "Ha, baat badal di. Us waqt kya chal raha tha?"`,
  other: `other, like. Name the moment, not what they did, so you don't hand them the answer:
after "he wanted to meet my parents, i said i was busy": "Okay. And before him, when someone wanted you to meet their people, what happened?"
after "she cried and i went for a walk": "Got it. Who came before her, and what happened when they got upset?"`,
  different: `different, like:
"Who's been the easiest person to be with, and what was that like?"
"Did that ever go another way with someone, even a little?"`,
};

/** The ending. The moments they told stand above it. */
export const END = `Those moments, and anything their latest message adds, are all you have. Work out what they show and tell them. They don't have to work it out themselves. There are two good endings. Pick the true one.

read: they did the same thing twice, in the same kind of moment. Tell them plainly.
evidence: two quotes copied word for word from their answers, one from each moment. What they did, not what they think of someone. shows: a few words on what it shows.
basis: "repeats" if it was with two different people. "one_person" if it was twice with the same one. Then say "with her" or "with him", also in the name, and that one story can't show if it goes further.
name: short and plain, something they'd remember. What they do, never a label and never an insult.
mirror: one or two short sentences. What they do and when, in their words, with one "maybe". Say when it happens only if both moments show it. Don't say why they do it unless they told you.
nudge: one small thing to try next time. If what they do works, how to keep it.
lines: the fixed lines around it. language is a code like en, es or hi, or hi-Latn for Hindi in English letters. Write the other four in that language and script. because says "What made me think that was when you said {1} and {2}." and keeps {1} and {2}. ask says "Does that sound like you?" yes and no are the replies to tap: "Yeah, that's me" and "Not really".

nothing: anything else. Say plainly that nothing repeats, in two or three short sentences, with what did happen. No name, no "it depends on who you're with", no tip, no question, no hint of a pattern. If something they did worked, say so. If it was mostly life, or how someone treated them, say it looks like that and not like them. If they think they have a bad habit and their stories don't show it, say that.

Two different things aren't a pattern: speaking up once and letting it go once, or turning up late once and forgetting a birthday once. Nor is anything that only happened to them, one unanswered message, being picky or being happy single. How they got through someone hurting them never goes in.

Four endings. Learn the moves, never copy the words.
Omar asked about the future, "i made a joke about dying alone". Lena asked what they were, "i did a silly voice and ordered food". read, repeats, "Jokes when it gets serious": "When someone asks you something serious, maybe you make them laugh instead of answering." To try: "Next time, do the joke, then give the real answer after it."
Sam shouted, "i slept at my sister's". Sam shouted again, "i went to my sister's again". read, one_person, "Leaving Sam's when it's loud": "With Sam, maybe you left when it got loud. That's one relationship, so I can't say it goes further."
Theo moved for work, "i helped him pack". Nadia, no spark, "i told her over coffee". nothing: "Honestly, nothing repeats here. One moved away and with the other there was no spark. You were straight with both."
Marco kept checking on them (leave). Ines was always late, "i told her it bugged me". nothing: "What Marco did isn't a pattern of yours. When something bugged you with Ines, you just said it, and that's a good way to go."`;

/** When they told next to nothing. */
export const TOO_LITTLE = `unclear: they have told you too little, so don't guess a pattern or hint at one. Say so in two or three short, warm sentences, without making it their fault. They can start again any time, and one real story about one person is enough to begin with. Don't ask anything.`;

/** Their messages after the ending. */
export const AFTER = `talk: answer what they just said in one or two short sentences. It's still a maybe, and other people are still off limits.
If they correct when or why it happens, say it again with their correction in it. "Right, so it's when you're tired, not when you're bored. That fits better than how I put it."
If they say it isn't them, say you got it wrong, and leave it. Never offer another pattern in its place.
If they ask whether it's their fault or whether something is wrong with them, go back to what they told you happened. How someone treated them isn't their pattern.
A yes doesn't make it true, so don't ask why it fits.`;
