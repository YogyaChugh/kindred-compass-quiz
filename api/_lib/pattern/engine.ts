import { z } from "zod/v4";
import { CAPS } from "./limits.js";

/** The chat itself: whose turn it is, what the AI may do next, and whether its reply is acceptable. */

const Person = z.object({ who: z.string(), what_happened: z.string() });
const Question = z.object({
  kind: z.literal("question"),
  text: z.string(),
  options: z.array(z.string()),
  follow_up: z.boolean(),
});
const Read = z.object({
  kind: z.literal("read"),
  name: z.string(),
  mirror: z.string(),
  insight: z.string(),
  nudge: z.string(),
  closing: z.string(),
  evidence: z.array(z.object({ quote: z.string(), shows: z.string() })),
});
/** Talking about the read after it has been given. */
const Talk = z.object({ kind: z.literal("talk"), text: z.string() });
const Support = z.object({ kind: z.literal("support"), text: z.string() });

const reply = <T extends z.ZodType>(r: T) => z.object({ people: z.array(Person), reply: r });

/** What the AI may answer with. It can't send a read while the caps say it's too early. */
export const SCHEMAS = {
  ask: reply(z.union([Question, Support])),
  askOrRead: reply(z.union([Question, Read, Support])),
  read: reply(z.union([Read, Support])),
  talkOrRead: reply(z.union([Talk, Read, Support])),
  talk: reply(z.union([Talk, Support])),
};
export type Stage = keyof typeof SCHEMAS;

export type ReadReply = z.infer<typeof Read>;
export interface AiReply {
  people: z.infer<typeof Person>[];
  reply: z.infer<typeof Question> | ReadReply | z.infer<typeof Talk> | z.infer<typeof Support>;
}

export interface Turn {
  question: string;
  options: string[];
  followUp: boolean;
  answer?: string;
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
}

export function stageOf(chat: Chat): Stage {
  if (chat.phase === "after") return chat.revisions < CAPS.maxRevisions ? "talkOrRead" : "talk";
  const asked = chat.turns.length;
  if (asked >= CAPS.maxQuestions) return "read";
  if (asked < CAPS.minQuestions || chat.people < CAPS.minPeople) return "ask";
  return "askOrRead";
}

const LOST = /^(um+ |uh+ |well |honestly |hmm+ )*(i )?(really |honestly |just )?(idk|dunno|don't (really )?(know|remember)|can't (really )?(say|think|remember|explain)|not (really |too )?sure|no (idea|clue)|hard to say|no comment|pass|skip)\b/;

const tapped = (t?: Turn) => t?.answer !== undefined && t.options.includes(t.answer);

/** They typed that they don't know, or next to nothing. */
const isLost = (t?: Turn) => {
  const a = words(t?.answer ?? "");
  return (LOST.test(a) && a.split(" ").length <= 5) || (t?.answer !== undefined && !a);
};
/** A tapped reply doesn't count: it was short because we wrote it. */
const isShort = (t?: Turn) => t?.answer !== undefined && !tapped(t) && words(t.answer).split(" ").length <= CAPS.shortAnswerWords;

/**
 * Options are for someone who is stuck, not for every question: people pick the nearest one
 * instead of saying it their own way. Never twice in a row, and only a couple of times a chat.
 * The opener has its own (OPENER_OPTIONS), which everyone sees, so those don't use up the couple.
 */
export function mayOffer(chat: Chat): boolean {
  if (chat.phase === "after") return false;
  const last = chat.turns[chat.turns.length - 1];
  if (!last || last.options.length) return false;
  if (chat.turns.slice(1).filter(t => t.options.length).length >= CAPS.maxOptionQuestions) return false;
  return isLost(last) || (isShort(last) && isShort(chat.turns[chat.turns.length - 2]));
}

/** Told to the AI after the latest answer. */
export function directive(chat: Chat): string {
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
  const lines = [`You have asked ${asked} of at most ${CAPS.maxQuestions} questions. They never see this count, so never mention it.`];
  if (chat.people < CAPS.minPeople && asked >= 2) lines.push("You have not heard about two different people yet. Work towards a second one.");
  if (chat.turns[asked - 1]?.followUp) lines.push("Your last question was already a follow-up, so move to another topic now.");
  if (tapped(chat.turns[asked - 1])) lines.push("They tapped a ready-made reply, so all you have is the topic. Ask what actually happened, so they tell it themselves.");
  lines.push(
    mayOffer(chat)
      ? "They seem stuck, so you may give 2 to 4 options with this question. Leave them out if an easier question would do."
      : "No options this turn: leave options empty and ask something they have to answer in their own words.",
  );
  lines.push(
    stage === "askOrRead"
      ? "If you can say something true and back it with their words, write the read. If not, keep talking and ask one more thing."
      : "Reply to what they just said and ask one thing. It is too early for a read.",
  );
  return lines.join(" ");
}

const words = (s: string) =>
  s.toLowerCase().replace(/[‘’]/g, "'").replace(/[^\p{L}\p{N}']+/gu, " ").trim();

/** True only if they really said it. A reply they tapped is our wording, not theirs. */
export function saidIt(quote: string, chat: Chat): boolean {
  const q = words(quote);
  if (q.length < 3) return false;
  return [...chat.turns.map(t => (tapped(t) ? "" : t.answer ?? "")), ...chat.after.map(a => a.you)].some(a => ` ${words(a)} `.includes(` ${q} `));
}

const BANNED = /\b(journey|you deserve|that's valid|leagues?|anxious attachment|avoidant|attachment style|trauma|narcissis\w*)\b/i;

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
  if (r.kind === "question") {
    if (!r.text.trim()) serious.push("The question was empty.");
    if (r.text.length > 400) serious.push("The question was far too long.");
    if ((r.text.match(/\?/g) ?? []).length > 1) minor.push("Ask one question, not two.");
    if (r.options.length === 1 || r.options.length > 4) minor.push("Give 2 to 4 options, or none.");
    if (r.follow_up && chat.turns[chat.turns.length - 1]?.followUp) minor.push("Don't follow up twice in a row. Move to another topic.");
    if (chat.turns.some(t => words(t.question) === words(r.text))) serious.push("You already asked that. Ask something new.");
    if (BANNED.test([r.text, ...r.options].join(" "))) minor.push("Don't use words your rules ban, or clinical terms.");
  }
  if (r.kind === "read") {
    const body = [r.name, r.mirror, r.insight, r.nudge, r.closing];
    if (body.some(s => !s.trim())) serious.push("Fill in every part of the read.");
    const made = r.evidence.filter(e => !saidIt(e.quote, chat));
    if (made.length) minor.push(`These quotes are not something they typed, copy their exact words: ${made.map(e => `"${e.quote}"`).join(", ")}`);
    if (r.evidence.length - made.length < CAPS.minEvidence) serious.push(`Give at least ${CAPS.minEvidence} quotes copied word for word from their answers.`);
    if (BANNED.test(body.join(" "))) serious.push("Don't use words your rules ban, or clinical terms.");
  }
  if (r.kind === "talk") {
    if (!r.text.trim() || r.text.length > 500) serious.push("Reply in one or two short sentences.");
    if (BANNED.test(r.text)) minor.push("Don't use words your rules ban, or clinical terms.");
  }
  if (r.kind === "support" && !r.text.trim()) serious.push("Write something caring.");
  return { serious, minor };
}

/** Only quotes they really said survive, whatever the AI sent. */
export const trimRead = (read: ReadReply, chat: Chat): ReadReply => ({
  ...read,
  evidence: read.evidence.filter(e => saidIt(e.quote, chat)).slice(0, 4),
});

/** A plain safety net that doesn't depend on the AI noticing. */
export const soundsUnsafe = (text: string) =>
  /\b(kill(ing)? myself|end(ing)? my life|suicid\w*|want to die|wanna die|don'?t want to (live|be alive)|(self[- ]?harm|cut(ting)? myself|hurt(ing)? myself))\b/i.test(
    text.replace(/[‘’]/g, "'"),
  );

export const SUPPORT_TEXT =
  "That sounds really heavy, and it matters more than a pattern check. Please talk to someone you trust or a professional about it.";
