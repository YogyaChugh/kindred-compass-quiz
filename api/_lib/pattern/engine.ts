import { z } from "zod/v4";
import { AREA_NAMES, AREAS, type Area } from "./guide.js";
import { CAPS } from "./limits.js";

/** The chat itself: whose turn it is, what the AI may do next, and whether its reply is acceptable. */

const Person = z.object({ who: z.string(), what_happened: z.string() });
const Question = z.object({
  kind: z.literal("question"),
  // Before the text, so all three are decided before the question is written.
  area: z.enum(AREA_NAMES),
  follow_up: z.boolean(),
  asks: z.enum(["facts", "feelings"]),
  text: z.string(),
});
const Read = z.object({
  kind: z.literal("read"),
  name: z.string(),
  mirror: z.string(),
  insight: z.string(),
  nudge: z.string(),
  closing: z.string(),
  evidence: z.array(z.object({ quote: z.string(), shows: z.string() })),
  /** The fixed lines around the read, in the visitor's language. English uses our own (see linesOf). */
  lines: z.object({ language: z.string(), because: z.string(), ask: z.string(), yes: z.string(), no: z.string() }),
});
/** Talking about the read after it has been given. */
const Talk = z.object({ kind: z.literal("talk"), text: z.string() });
/** The honest ending when they told us too little to see anything. */
const Unclear = z.object({ kind: z.literal("unclear"), text: z.string() });
const Support = z.object({ kind: z.literal("support"), text: z.string() });
/** They insulted the chat itself. The first time: ask them to stop, then carry on. Two parts, so the asking can't be left out. */
const Boundary = z.object({ kind: z.literal("boundary"), ask_to_stop: z.string(), next_question: z.string() });
/** They went on after that, so the chat ends. */
const Goodbye = z.object({ kind: z.literal("goodbye"), text: z.string() });

/** Who their latest message insults, decided before the reply is written. */
const InsultTo = z.enum(["nobody", "someone_in_their_story", "you"]);

const reply = <T extends z.ZodType>(r: T) => z.object({ people: z.array(Person), insult_to: InsultTo, reply: r });

const schemas = <T extends typeof Boundary | typeof Goodbye>(Insulted: T) => ({
  ask: reply(z.union([Question, Insulted, Support])),
  askOrRead: reply(z.union([Question, Read, Insulted, Support])),
  read: reply(z.union([Read, Insulted, Support])),
  unclear: reply(z.union([Unclear, Insulted, Support])),
  talkOrRead: reply(z.union([Talk, Read, Insulted, Support])),
  talk: reply(z.union([Talk, Insulted, Support])),
});
const FIRST = schemas(Boundary);
const WARNED_BEFORE = schemas(Goodbye);
export type Stage = keyof typeof FIRST;

/**
 * What the AI may answer with. It can't send a read while the caps say it's too early, say
 * goodbye to someone it never warned, or warn someone twice.
 */
export const schemaOf = (chat: Chat) => (chat.warned ? WARNED_BEFORE : FIRST)[stageOf(chat)];

export type ReadReply = z.infer<typeof Read>;
export interface AiReply {
  people: z.infer<typeof Person>[];
  insult_to: z.infer<typeof InsultTo>;
  reply: z.infer<typeof Question> | ReadReply | z.infer<typeof Talk> | z.infer<typeof Unclear> | z.infer<typeof Boundary> | z.infer<typeof Goodbye> | z.infer<typeof Support>;
}

export interface Turn {
  question: string;
  options: string[];
  /** The part of their dating life it asked about. The opener has none, nor do chats from before the guide. */
  area?: Area;
  /** It stayed on the same moment as the question before it. */
  followUp: boolean;
  /** The AI's own word that it asked how they felt, what they were thinking or why. */
  feelings?: true;
  answer?: string;
  /** The answer was an insult aimed at the chat, so it tells us nothing about them. */
  insult?: true;
}

export interface Chat {
  id: string;
  startedAt: number;
  /** Questions and answers up to the read. The first one is the fixed opener. */
  turns: Turn[];
  people: number;
  phase: "asking" | "after";
  read?: ReadReply;
  /** The read as it was sent, and the talk that followed it. */
  sent?: string;
  after: { you: string; reply?: string }[];
  revisions: number;
  /** They have been asked once to stop insulting the chat. */
  warned?: true;
  /** Ended because they went on after that. */
  ended?: true;
}

export function stageOf(chat: Chat): Stage {
  if (chat.phase === "after") return chat.revisions < CAPS.maxRevisions ? "talkOrRead" : "talk";
  const asked = chat.turns.length;
  if (asked >= CAPS.minQuestions && wordsTold(chat) < CAPS.storyWords) return "unclear";
  if (asked >= CAPS.maxQuestions) return enoughTold(chat) ? "read" : "unclear";
  if (asked < CAPS.minQuestions || chat.people < CAPS.minPeople || !enoughTold(chat) || !exploredEnough(chat)) return "ask";
  return "askOrRead";
}

const LOST =
  /^((um+|uh+|well|honestly|hmm+|i|really|just|like|literally|still|have|again|already|told (you|u)|said|as|bro|yaar|mujhe|mereko) )*(idk|dunno|(don'?t|do not) (really |even |actually )?(know|remember)|(can'?t|can ?not) (really |even )?(say|think|remember|explain)|not (really |too )?sure|no (idea|clue)|hard to say|no comment|pass|skip|p(a)?ta n(a)?hi|n(a)?hi p(a)?ta|no s[eé]|ni idea|पता नहीं|नहीं पता)(?= |$)/;
/** "...how I felt" or "...what to say" after it adds nothing. "...what I want" does, so it isn't here. */
const ABOUT_WHAT =
  /^(how|what|why) (to|i|it|that) ?((really|even|was|did|made|me|should) )*(say|said|tell you|describe( it| that)?|explain( it| that)?|put it|feel|felt|feeling|think|thought|thinking|did (it|that))( (about|it|that|this|then|there|back then|at the time|when|after|during|happened))*$|^(kya|kaise|kaisa) (bolu|bolun|kahu|kahun|batau|bataun|laga|lagta)( .{0,12})?$/;
const FILLER = /(^| )(tbh|lol|haha|man|bro|dude|yaar|really|honestly|sorry|much|at all|to be honest)(?= |$)/g;

/** Scripts written without spaces get about two letters to a word. */
const countWords = (s: string) => {
  const w = words(s);
  return (w ? w.split(" ").length : 0) + Math.floor((w.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/gu) ?? []).length / 2);
};
const tapped = (t?: Turn) => t?.answer !== undefined && t.options.includes(t.answer);

/** They typed "idk" and nothing more, or no words at all. "idk, it just stopped" does tell us something. */
export const isLost = (t?: Turn) => {
  if (t?.answer === undefined || tapped(t)) return false;
  const a = words(t.answer);
  if (!a) return true;
  if (!LOST.test(a)) return false;
  // Twice, for "I don't know, I really don't know".
  const rest = a.replace(LOST, "").trim().replace(LOST, "").replace(FILLER, " ").replace(/ +/g, " ").trim();
  return rest.split(" ").length <= 1 || ABOUT_WHAT.test(rest);
};
/** What this answer tells us, in words. Our own wording and "idk" count for nothing. */
const told = (t?: Turn) => (t?.answer === undefined || t.insult || tapped(t) || isLost(t) || (leftAlone(t) && countWords(t.answer) <= 10) ? 0 : countWords(t.answer));
const isShort = (t?: Turn) => t?.answer !== undefined && !tapped(t) && told(t) < CAPS.storyWords;
const wordsTold = (chat: Chat) => chat.turns.reduce((n, t) => n + told(t), 0);

/** Without this a read would be made up out of one-word answers. */
export const enoughTold = (chat: Chat) =>
  chat.turns.filter(t => told(t) >= CAPS.storyWords).length >= CAPS.minStories || wordsTold(chat) >= CAPS.minWords;

const areasAsked = (chat: Chat) => chat.turns.map(t => t.area).filter((a): a is Area => !!a);
/** One story from one side isn't a person. A chat that never said which parts it asked about isn't held up. */
const exploredEnough = (chat: Chat) => {
  const asked = areasAsked(chat);
  return !asked.length || new Set(asked).size >= CAPS.minAreas;
};
/** Asked about enough: three times in the chat, or in both of the last two questions. */
export const isFull = (chat: Chat, area: Area) => {
  const asked = areasAsked(chat);
  const recent = chat.turns.slice(-CAPS.maxAreaInRow);
  return asked.filter(a => a === area).length >= CAPS.maxPerArea || (recent.length === CAPS.maxAreaInRow && recent.every(t => t.area === area));
};

/** They asked to leave a subject alone. It stays closed for the rest of the chat. */
const LEAVE_IT =
  /\b(don'?t|do not|rather not|can we not|won'?t) ((really|even) )?((want|wanna|like|need) )?(to )?(talk|go into|get into|discuss|go there)( about)?( (it|this|that|him|her|them|any ?more|now|right now|again|please))*\W*$|\b(too|still) (painful|raw)\b|\bnone of your business\b|\b(let'?s|can we) (skip|leave|drop) (it|this|that)\b|\b(baat nahi karni|nahi batana|rehne do|chh?odo)\b|(बात नहीं करनी|नहीं बताना|रहने दो|छोड़ो)/iu;
const leftAlone = (t?: Turn) => t?.answer !== undefined && !tapped(t) && LEAVE_IT.test(straight(t.answer));

/** How many times in a row they have just said they don't know. */
const stuckFor = (chat: Chat) => {
  let n = 0;
  while (isLost(chat.turns[chat.turns.length - 1 - n])) n++;
  return n;
};

/** The question itself, without the few words before it. */
const questionIn = (text: string) => (straight(text).match(/[^.!…?？\n]*[?？]/g) ?? [straight(text)]).join(" ").toLowerCase();

/** "How did that feel?" in its many wordings. The AI also says so itself (asks), and that covers other languages. */
const FEELINGS = [
  /\bhow\b[^?]*\b(feel|feeling|felt|take it|sit with you)\b/,
  /\bwhat (did|do|does|were|are|was|is) (you|u|it|that)( \w+)? (feel|feeling|thinking)\b/,
  /\b(make|made|making|left|leave) (you|u) feel(ing)?\b/,
  /\b(in|through|on) your (head|mind)\b/,
  /\blike for (you|u)\b/,
  /\b(hardest|worst|toughest) (part|thing|bit)\b|\b(hurt|hit|bothered|stung|got to) (you|u) (the )?(most|hardest)\b/,
  /^\W*((and|so|but) )*why\b|\bwhy (do|did|were|was|are|is|didn't|don't) (you|u|that|it)\b/,
  /\b(kaisa|kaisi|kesa) (laga|lagi|lagta|lag|feel)\b|\bkya (feel|mehsoos)\b|\b(dimaa?g|mann?|dil) (me|mein|main|mai)\b|\bkyu(n)?\b/,
  /(कैसा|कैसी) (लग|महसूस)|क्या महसूस|(दिमाग|मन|दिल) में|क्यों/,
];
export const asksFeelings = (text: string) => FEELINGS.some(f => f.test(questionIn(text)));
const wasFeelings = (t: Turn) => t.feelings === true || asksFeelings(t.question);

/** "You already asked me that." */
const FED_UP =
  /\bi('ve)? (already|just|literally) ((told|answered) (you|u)|(said|answered)( (that|it|so))?(?=\W*$))|\b(told|said) (you|u) (that |this )?(already|before)\b|\b(you|u) (already|just|keep|kept|literally) (just )?ask|\bstop asking\b|\bsame question\b|\basked (me )?(that|this|it) (already|before)\b|\b(wahi|same) sawaa?l\b|\bbataya (to|toh)\b/i;

/** They have nothing more to say about this moment, or we have asked about it enough. */
export const mustMoveOn = (chat: Chat) => {
  const last = chat.turns[chat.turns.length - 1];
  return !!last && (last.followUp || isLost(last) || leftAlone(last) || FED_UP.test(straight(last.answer ?? "")));
};

/**
 * When asking how they felt again would be pushy: right after asking it, right after "I don't know",
 * once they have answered it with "I don't know", or after the most a chat may ask.
 */
export const noMoreFeelings = (chat: Chat) => {
  const asked = chat.turns.filter(wasFeelings);
  const last = chat.turns[chat.turns.length - 1];
  return asked.length >= CAPS.maxFeelings || asked.some(isLost) || (!!last && (wasFeelings(last) || isLost(last) || FED_UP.test(straight(last.answer ?? ""))));
};

const COMMON = new Set(
  "a an the and or so but of to in on at for with from about after before then when once while that this it its you your he him his she her they them their was were is are did do does had have has be been how what who where why which just first last next right one time thing like tell me ever you'd you've going back okay ek phir fir uske usne tum tumne kya kab ke ki ka ko se hai tha thi mein".split(" "),
);
const keywords = (text: string) => new Set(words(questionIn(text)).split(" ").filter(w => w && !COMMON.has(w)));
/** The same question with other words around it. Needs two telling words in common, so it misses some and rarely flags a new one. */
export const sameAsk = (a: string, b: string) => {
  const [x, y] = [keywords(a), keywords(b)];
  const shared = [...x].filter(w => y.has(w)).length;
  return shared >= 2 && shared / Math.min(x.size, y.size) >= 0.75;
};

/** Told to the AI after the latest answer. */
export const directive = (chat: Chat) => [turnNote(chat), RETOLD.test(latest(chat)) && MEANT_FOR, chat.warned && WARNED].filter(Boolean).join(" ");

const WARNED = "You have already asked them once to stop insulting you. If their latest message insults you again, use goodbye.";
const latest = (chat: Chat) => (chat.phase === "after" ? chat.after[chat.after.length - 1]?.you : chat.turns[chat.turns.length - 1]?.answer) ?? "";
/** Words for telling what was said to someone, in the languages we see most. Only a hint: the AI still decides who an insult is for. */
const RETOLD = /\b(said|saying|say|texted|wrote|yelled|screamed|shouted|(told|tell|telling|called) (her|him|them|my)|(her|his|their) face|bola|boli|bolna|kaha|kehna|dije|decirle)\b|(कहा|बोला|कहना|बोलना)/iu;
const MEANT_FOR = "Their latest message may be about what they said, or wanted to say, to someone. If it is, an insult in it is for that person, not for you.";

/** Which parts it has asked about, and which are left. The AI forgets this in a longer chat; the server doesn't. */
function areaNote(chat: Chat): string {
  const asked = areasAsked(chat);
  if (!asked.length) return "";
  const left = AREA_NAMES.filter(a => !asked.includes(a));
  const full = AREA_NAMES.filter(a => isFull(chat, a));
  const had = [...new Set(asked)].map(a => `${a} (${asked.filter(b => b === a).length})`).join(", ");
  return [
    `Parts you have asked about: ${had}. Not yet: ${left.join(", ")}.`,
    full.length ? `You have had enough of ${full.join(" and ")}, so go to another part.` : "",
    // Not a queue: it only matters which one their words lead to.
    "Go where their last answer leads.",
    chat.turns.length >= CAPS.minQuestions - 1 && !asked.includes("different") ? "You haven't checked your hunch yet: ask about someone or some time it went differently." : "",
  ].filter(Boolean).join(" ");
}

function turnNote(chat: Chat): string {
  const asked = chat.turns.length;
  const stage = stageOf(chat);
  if (chat.phase === "after") {
    const last = chat.after.length >= CAPS.maxAfter ? " This is your last message, so end it warmly and don't ask anything." : "";
    const fix = stage === "talkOrRead"
      ? "If they told you what is off, write one corrected read: keep what still holds and quote only their own words. If they only said it is off, ask what doesn't fit. Otherwise reply"
      : "Reply";
    return `You have given your read and they have answered it. ${fix} to what they said in one or two short sentences, without repeating the read.${last}`;
  }
  if (stage === "read") {
    const thin = chat.people < CAPS.minPeople
      ? " They have told you about fewer than two people, so say in the insight that this is an early read."
      : "";
    return `You have asked ${asked} questions, which is the limit. Write the read now.${thin}`;
  }
  if (stage === "unclear") {
    return "They have told you too little to see a pattern, so don't guess one, name one or hint at one. Tell them so in two or three short, warm sentences, without making it their fault. Say they can start again any time, and that one real story about one person is enough to begin with. Don't ask anything.";
  }
  const lines = [`You have asked ${asked} of at most ${CAPS.maxQuestions} questions. They never see this count, so never mention it.`];
  if (chat.people < CAPS.minPeople && asked >= 2)
    lines.push(asked >= CAPS.otherPersonBy ? "You have only heard about one person. Ask about someone else now." : "You have not heard about two different people yet. Work towards a second one.");
  const areas = areaNote(chat);
  if (areas) lines.push(areas);
  if (tapped(chat.turns[asked - 1])) lines.push("They tapped a ready-made reply, so all you have is the topic. Ask what actually happened, so they tell it themselves.");
  const stuck = stuckFor(chat);
  if (stuck) lines.push("They don't know, and that's their answer. Leave that moment alone. Pick a different angle from EASIER QUESTIONS, one you haven't used, and keep it small.");
  else if (leftAlone(chat.turns[asked - 1])) lines.push("They want to leave that alone. Say that's fine in a few words, and ask about something lighter.");
  else if (FED_UP.test(straight(latest(chat)))) lines.push("They may be telling you that you already asked. If so, own it in a few words.");
  if (stuck > 1) lines.push(`That is ${stuck} in a row. Ask for one plain thing that happened.`);
  else if (!stuck && isShort(chat.turns[asked - 1]) && isShort(chat.turns[asked - 2])) lines.push("Their answers are very short. Ask about one real moment, not how things are in general.");
  if (mustMoveOn(chat)) lines.push("Move on now: another person, another time or how something started. follow_up is false.");
  if (chat.turns.slice(0, -1).some(leftAlone)) lines.push("Earlier they asked to leave a subject alone. Stay off it.");
  if (noMoreFeelings(chat)) lines.push("Don't ask how they felt, what they were thinking or why, in any wording. asks is facts.");
  lines.push("They answer in their own words, so don't put possible answers in the question.");
  lines.push(
    stage === "askOrRead"
      ? `If you can say something true and back it with their words, write the read. ${mustMoveOn(chat) ? "They may be done with questions, so ask another only if you really can't." : "If not, keep talking and ask one more thing."}`
      : "Reply to what they just said and ask one thing. It is too early for a read.",
  );
  return lines.join(" ");
}

const words = (s: string) =>
  s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{M}\p{N}']+/gu, " ").trim();

/** True only if they really said it. A reply they tapped is our wording, and "idk" says nothing. */
export function saidIt(quote: string, chat: Chat): boolean {
  const q = words(quote);
  if (q.length < 3) return false;
  return [...chat.turns.map(t => (tapped(t) || isLost(t) ? "" : t.answer ?? "")), ...chat.after.map(a => a.you)].some(a => ` ${words(a)} `.includes(` ${q} `));
}

const BANNED = /\b(journey|you deserve|that's valid|leagues?|anxious attachment|avoidant|attachment style|trauma|narcissis\w*)\b/i;

/** "Was it him or you?" hands them the answers, like options would. */
const EITHER_OR = /\bor (?!so\b|two\b|less\b|more\b|not\b)[^.?!]*\?/i;
/** Saying who was right or to blame. We only heard one side. */
const TAKES_SIDES =
  /\b(wasn't|isn't|weren't|aren't|not) (yours to|your fault|on you|your (job|doing|responsibility))\b|\bthat weren't yours\b|\byou weren't (imagining|wrong|crazy|paranoid|overreacting)\b|\byou were right\b|\b(gut|hunch(es)?|instincts?|radar)('s| is| was| were) (right|working|spot on|onto something)\b/i;
/** A verdict on someone. As a quote it would read as ours. */
const VERDICT = /\b(manipulat\w*|controlling|toxic|abus\w*|gasl\w*|narcissis\w*|psycho\w*|liar|selfish|cruel|evil)\b/i;
const NO_SIDES = "Don't say who was right, wrong or to blame, even kindly. Stay with what this person does, as a maybe.";
const straight = (s: string) => s.replace(/[‘’]/g, "'");

/** Our lines in English, and as a fallback when the AI's aren't usable. */
export const ENGLISH = {
  because: "What made me think that was when you said {1} and {2}.",
  ask: "Does that sound like you?",
  yes: "Yeah, that's me",
  no: "Not really",
};
export function linesOf(read: ReadReply): typeof ENGLISH {
  const l = read.lines;
  if (!l || /^en/i.test(l.language.trim())) return ENGLISH;
  const all = [l.because, l.ask, l.yes, l.no];
  const usable = all.every(s => s.trim() && s.length <= 120) && l.because.split("{1}").length === 2 && l.because.split("{2}").length === 2;
  return usable ? { because: l.because.trim(), ask: l.ask.trim(), yes: l.yes.trim(), no: l.no.trim() } : ENGLISH;
}

export interface Problems {
  /** Never shown to anyone: the reply is thrown away if these remain. */
  serious: string[];
  /** Style slips. Worth one more try, not worth failing the chat. */
  minor: string[];
}

export function check(ai: AiReply, chat: Chat): Problems {
  const serious: string[] = [];
  const minor: string[] = [];
  const r = ai.reply;
  const answer = chat.warned ? "goodbye" : "boundary";
  if ((r.kind === answer) !== (ai.insult_to === "you") && r.kind !== "support") {
    // A goodbye to someone who didn't insult the chat must never go out.
    (r.kind === "goodbye" ? serious : minor).push(`Use ${answer} when insult_to is you, and only then.`);
  }
  if (r.kind === "boundary" && (!r.ask_to_stop.trim() || !r.next_question.trim() || r.ask_to_stop.length + r.next_question.length > 400)) serious.push("Fill in both parts, each in one short sentence.");
  if (r.kind === "goodbye") {
    if (!r.text.trim() || r.text.length > 400) serious.push("Say it in one or two short sentences.");
    if (asks(r.text)) minor.push("The chat ends here, so say goodbye and don't ask anything.");
  }
  if (r.kind === "question") {
    if (!r.text.trim()) serious.push("The question was empty.");
    if (r.text.length > 400) serious.push("The question was far too long.");
    if (EITHER_OR.test(r.text)) minor.push("Don't offer answers to choose from in the question. Ask it open.");
    if (chat.turns.some(t => words(t.question) === words(r.text))) serious.push("You already asked that. Ask something new.");
    else if (chat.turns.some(t => sameAsk(t.question, r.text))) minor.push("You already asked that in other words. Ask about something else.");
    if (isFull(chat, r.area)) minor.push(`You have asked enough about ${AREAS[r.area]}. Ask about another part of their dating life.`);
    if (r.follow_up && mustMoveOn(chat)) minor.push("Leave that moment. Ask about another person, another time or how something started.");
    if ((r.asks === "feelings" || asksFeelings(r.text)) && noMoreFeelings(chat)) minor.push("Don't ask how they felt, what they were thinking or why again. Ask for something that happened.");
    if (BANNED.test(r.text)) minor.push("Don't use words your rules ban, or clinical terms.");
  }
  if (r.kind === "read") {
    const body = [r.name, r.mirror, r.insight, r.nudge, r.closing];
    if (body.some(s => !s.trim())) serious.push("Fill in every part of the read.");
    const made = r.evidence.filter(e => !saidIt(e.quote, chat));
    // Enough real ones left: the made-up ones are dropped (see trimRead), which is quicker than asking again.
    if (r.evidence.length - made.length < CAPS.minEvidence)
      serious.push(`Give at least ${CAPS.minEvidence} quotes copied word for word from their answers.${made.length ? ` They never typed: ${made.map(e => `"${e.quote}"`).join(", ")}` : ""}`);
    if (BANNED.test(body.join(" "))) serious.push("Don't use words your rules ban, or clinical terms.");
    if (TAKES_SIDES.test(straight(body.join(" ")))) minor.push(NO_SIDES);
    if (r.lines && !/^en/i.test(r.lines.language.trim()) && linesOf(r) === ENGLISH) minor.push("Write all of lines in their language, with {1} and {2} once each in because.");
  }
  if (r.kind === "talk") {
    if (!r.text.trim() || r.text.length > 500) serious.push("Reply in one or two short sentences.");
    if (BANNED.test(r.text)) minor.push("Don't use words your rules ban, or clinical terms.");
    if (TAKES_SIDES.test(straight(r.text))) minor.push(NO_SIDES);
  }
  if (r.kind === "unclear") {
    if (!r.text.trim() || r.text.length > 500) serious.push("Say it in two or three short sentences.");
    if (r.text.includes("?")) minor.push("Don't ask anything.");
    if (BANNED.test(r.text)) minor.push("Don't use words your rules ban, or clinical terms.");
  }
  if (r.kind === "support" && !r.text.trim()) serious.push("Write something caring.");
  return { serious, minor };
}

/** In any script we expect. */
export const asks = (text: string) => /[?？؟]/.test(text);

/** One question at a time: the first one stays. Cutting the second takes no time, asking the AI again takes seconds. */
export const oneQuestion = (text: string) => {
  const end = text.search(/[?？]/) + 1;
  // A tiny first one ("Really?") only leads into the real question.
  return end && /[?？]/.test(text.slice(end)) && words(text.slice(0, end)).split(" ").length > 3 ? text.slice(0, end) : text;
};

/** Only quotes they really said survive, whatever the AI sent. Ones that pass a verdict on someone go last, or out if there are enough without them. */
export const trimRead = (read: ReadReply, chat: Chat): ReadReply => {
  const said = read.evidence.filter(e => saidIt(e.quote, chat));
  const plain = said.filter(e => !VERDICT.test(e.quote));
  const evidence = plain.length >= CAPS.minEvidence ? plain : [...plain, ...said.filter(e => VERDICT.test(e.quote))];
  return { ...read, evidence: evidence.slice(0, 4) };
};

/** A plain safety net that doesn't depend on the AI noticing. */
export const soundsUnsafe = (text: string) =>
  /\b(kill(ing)? myself|end(ing)? my life|suicid\w*|want to die|wanna die|don'?t want to (live|be alive)|(self[- ]?harm|cut(ting)? myself|hurt(ing)? myself))\b/i.test(
    text.replace(/[‘’]/g, "'"),
  );

export const SUPPORT_TEXT =
  "That sounds really heavy, and it matters more than a pattern check. Please talk to someone you trust or a professional about it.";
