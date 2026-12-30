import { CAPS } from "./limits.js";
import { asks, check, directive, linesOf, movesOf, nameOf, oneQuestion, stageOf, trimRead, type AiReply, type Chat, type ReadReply } from "./engine.js";
import { OPENER, OPENER_OPTIONS } from "./opener.js";

/** One turn of the chat, whichever way the AI is reached. Nothing here needs a server. */

export interface AiMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

/** Asks the AI once, with `ms` to answer in. Swapped for a stand-in in tests. */
export type Ask = (chat: Chat, note?: string, ms?: number) => Promise<AiReply>;

export class NoAnswer extends Error {}

export function toMessages(chat: Chat, note?: string): AiMessage[] {
  const messages: AiMessage[] = [{ role: "user", content: "Hi." }];
  for (const t of chat.turns) {
    messages.push({ role: "assistant", content: t.options.length ? `${t.question}\n(Options: ${t.options.join(" / ")})` : t.question });
    messages.push({ role: "user", content: t.answer ?? "" });
  }
  if (chat.sent) messages.push({ role: "assistant", content: chat.sent });
  for (const a of chat.after) {
    messages.push({ role: "user", content: a.you });
    if (a.reply) messages.push({ role: "assistant", content: a.reply });
  }
  const system = note ? `${directive(chat)} Your last try was rejected: ${note}` : directive(chat);
  messages.push({ role: "system", content: system });
  return messages;
}

/**
 * One turn: ask, check the reply against the rules, and give the AI one more go if it broke any.
 * If it still made up quotes or left parts out, this throws. Visitors never get a stand-in answer.
 * Both tries share one time limit, so a second one can't double a wait that is already long.
 */
export async function nextReply(chat: Chat, ask: Ask, now: () => number = Date.now): Promise<AiReply> {
  const started = now();
  const left = () => CAPS.replyMs - (now() - started);
  // Times and counts only: never the visitor's words.
  const log = (tries: number, why: string) => console.info(`pattern chat: ${stageOf(chat)} took ${now() - started} ms, ${tries} ${tries > 1 ? "tries" : "try"}${why}`);
  const first = tidy(await ask(chat, undefined, left()));
  const p1 = check(first, chat);
  const broke = p1.serious.length || p1.minor.length ? ` (${first.reply.kind} broke ${p1.serious.length} serious, ${p1.minor.length} minor)` : "";
  if (!broke || (!p1.serious.length && !p1.unproven && left() < CAPS.minAttemptMs)) {
    log(1, broke);
    return first;
  }
  // It claimed a repeat its quotes don't show. Take that choice away rather than ask it to be careful.
  const again: Chat = p1.unproven ? { ...chat, noRepeat: true } : chat;
  let second: AiReply;
  try {
    if (left() < CAPS.minAttemptMs) throw new NoAnswer("out of time");
    second = tidy(await ask(again, [...p1.serious, ...p1.minor].join(" "), left()));
    log(2, broke);
  } catch (e) {
    if (!p1.serious.length && !p1.unproven) return first;
    throw e;
  }
  const p2 = check(second, chat);
  if (!p2.serious.length) return second;
  if (!p1.serious.length && !p1.unproven) return first;
  throw new NoAnswer(`rules broken twice: ${p2.serious.join(" ")}`);
}

/** Only when the AI ends a chat with a question instead of a goodbye. */
export const GOODBYE = "I'm going to leave it here. You can start a new chat any time.";

const tidy = (ai: AiReply): AiReply =>
  ai.reply.kind === "question" ? { ...ai, reply: { ...ai.reply, text: oneQuestion(ai.reply.text.trim()) } } : ai;

/** What the page shows for one turn: one or more messages, and replies they can tap. */
export interface Said {
  messages: string[];
  options: string[];
  /** The pattern's name, when this is the read. */
  name?: string;
  /** Someone may be at risk: the chat stops and shows where to get help. */
  support?: true;
  /** False once the chat has ended. */
  open: boolean;
}

const quoted = (e: { quote: string }) => `“${e.quote.trim().replace(/[.,!?]+$/, "")}”`;

const readMessages = (r: ReadReply) => {
  const [first, second] = r.evidence.map(quoted);
  // Functions, because a "$" in someone's words means something to replace().
  const because = linesOf(r).because.replace(/\{([12])\}/g, (_, n) => (n === "1" ? first : second));
  return [`${r.mirror.trim()} ${r.insight.trim()}`, because, `${r.nudge.trim()} ${r.closing.trim()}`, linesOf(r).ask];
};

export const newChat = (id: string, startedAt: number): Chat => ({
  id,
  startedAt,
  turns: [{ question: OPENER.join(" "), options: OPENER_OPTIONS, followUp: false }],
  people: 0,
  phase: "asking",
  after: [],
  revisions: 0,
});

/** Puts what they typed into the chat. False if it isn't their turn. */
export function hear(chat: Chat, text: string): boolean {
  if (chat.ended) return false;
  if (chat.phase === "after") {
    if (chat.after.length >= CAPS.maxAfter) return false;
    chat.after.push({ you: text });
    return true;
  }
  const last = chat.turns[chat.turns.length - 1];
  if (!last || last.answer !== undefined) return false;
  last.answer = text;
  return true;
}

/** Writes the AI's reply into the chat and returns what to show. */
export function applyReply(chat: Chat, ai: AiReply): Said {
  const r = ai.reply;
  chat.people = Math.max(chat.people, new Set(ai.people.map(p => nameOf(p.who)).filter(Boolean)).size);
  chat.moves = movesOf(chat, ai.people);
  if (ai.nobody_else && chat.people === 1) chat.nobodyElse = true;
  if (chat.people > 1) delete chat.nobodyElse;
  if (r.kind === "support") return { messages: [r.text.trim()], options: [], support: true, open: false };
  const open = chat.after.length < CAPS.maxAfter;
  const latest = chat.after[chat.after.length - 1];
  if (r.kind === "goodbye") {
    chat.ended = true;
    // The AI's own goodbye, unless it still asks something: there is no box left to answer in.
    return { messages: [asks(r.text) ? GOODBYE : r.text.trim()], options: [], open: false };
  }
  if (r.kind === "boundary") {
    const text = `${r.ask_to_stop.trim()} ${r.next_question.trim()}`;
    // Only an insult the AI itself puts down as aimed at the chat counts. Swearing about someone else never does.
    if (ai.insult_to === "you") {
      if (!latest) chat.turns[chat.turns.length - 1].insult = true;
      chat.warned = true;
    }
    if (latest) latest.reply = text;
    else chat.turns.push({ question: text, options: [], followUp: false });
    return { messages: [text], options: [], open };
  }
  if (r.kind === "read") {
    chat.read = trimRead(r, chat);
    const messages = readMessages(chat.read);
    if (!open) messages.pop();
    const sent = [chat.read.name, ...messages].join("\n");
    if (latest) {
      latest.reply = sent;
      chat.revisions += 1;
    } else {
      chat.sent = sent;
      chat.phase = "after";
    }
    return { messages, name: chat.read.name.trim(), options: open ? [linesOf(chat.read).yes, linesOf(chat.read).no] : [], open };
  }
  if (r.kind === "talk") {
    latest.reply = r.text.trim();
    return { messages: [latest.reply], options: [], open };
  }
  if (r.kind === "unclear") return { messages: [r.text.trim()], options: [], open: false };
  // Only the opener has options to tap. Anything the AI adds is left out here.
  // The first question after the opener starts the story, so it never counts as going back over a moment.
  chat.turns.push({ question: r.text.trim(), options: [], followUp: r.follow_up && chat.turns.length > 1, area: r.area, ...(r.about === "someone_else" && chat.people ? { someoneElse: true as const } : {}), ...(r.asks === "feelings" ? { feelings: true as const } : {}) });
  return { messages: [r.text.trim()], options: [], open };
}
