import { CAPS } from "./limits.js";
import { check, directive, linesOf, mayOffer, trimRead, type AiReply, type Chat, type ReadReply } from "./engine.js";
import { OPENER, OPENER_OPTIONS } from "./opener.js";

/** One turn of the chat, whichever way the AI is reached. Nothing here needs a server. */

export interface AiMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

/** Asks the AI once. Swapped for a stand-in in tests. */
export type Ask = (chat: Chat, note?: string) => Promise<AiReply>;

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

/** Options the AI sent when they aren't allowed never reach the visitor. */
const tidy = (ai: AiReply, chat: Chat): AiReply =>
  ai.reply.kind === "question" && ai.reply.options.length && !mayOffer(chat) ? { ...ai, reply: { ...ai.reply, options: [] } } : ai;

/**
 * One turn: ask, check the reply against the rules, and give the AI one more go if it broke any.
 * If it still made up quotes or left parts out, this throws. Visitors never get a stand-in answer.
 */
export async function nextReply(chat: Chat, ask: Ask): Promise<AiReply> {
  const first = tidy(await ask(chat), chat);
  const p1 = check(first, chat);
  if (!p1.serious.length && !p1.minor.length) return first;
  let second: AiReply;
  try {
    second = tidy(await ask(chat, [...p1.serious, ...p1.minor].join(" ")), chat);
  } catch (e) {
    if (!p1.serious.length) return first;
    throw e;
  }
  const p2 = check(second, chat);
  if (!p2.serious.length) return second;
  if (!p1.serious.length) return first;
  throw new NoAnswer(`rules broken twice: ${p2.serious.join(" ")}`);
}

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
  chat.people = Math.max(chat.people, new Set(ai.people.map(p => p.who.trim().toLowerCase()).filter(Boolean)).size);
  if (r.kind === "support") return { messages: [r.text.trim()], options: [], support: true, open: false };
  const open = chat.after.length < CAPS.maxAfter;
  const latest = chat.after[chat.after.length - 1];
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
  const options = r.options.map(o => o.trim()).filter(Boolean).slice(0, 4);
  chat.turns.push({ question: r.text.trim(), options, followUp: r.follow_up });
  return { messages: [r.text.trim()], options, open };
}
