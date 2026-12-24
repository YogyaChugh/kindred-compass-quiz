import { CAPS } from "./limits.js";
import { check, directive, trimRead, type AiReply, type Chat } from "./engine.js";

/** One turn of the chat, whichever way the AI is reached. Nothing here needs a server. */

export interface AiMessage {
  role: "user" | "assistant" | "system";
  content: string;
}

/** Asks the AI once. Swapped for a stand-in in tests. */
export type Ask = (chat: Chat, note?: string) => Promise<AiReply>;

export class NoAnswer extends Error {}

export function toMessages(chat: Chat, note?: string): AiMessage[] {
  const messages: AiMessage[] = [
    { role: "user", content: `My name is ${chat.name}. Where I am with dating: ${chat.status}.` },
  ];
  for (const t of chat.turns) {
    messages.push({ role: "assistant", content: t.options.length ? `${t.question}\n(Options: ${t.options.join(" / ")})` : t.question });
    messages.push({ role: "user", content: t.answer ?? "" });
  }
  if (chat.phase === "checking" && chat.read) {
    const { name, mirror, insight, nudge, closing } = chat.read;
    messages.push({ role: "assistant", content: `${name}\n${[mirror, insight, nudge, closing].join(" ")}\nDoes this sound like you?` });
    messages.push({ role: "user", content: chat.correction ?? "Not quite." });
  }
  const system = note ? `${directive(chat)} Your last try was rejected: ${note}` : directive(chat);
  messages.push({ role: "system", content: system });
  return messages;
}

/**
 * One turn: ask, check the reply against the rules, and give the AI one more go if it broke any.
 * If it still made up quotes or left parts out, this throws. Visitors never get a stand-in answer.
 */
export async function nextReply(chat: Chat, ask: Ask, onCall: () => Promise<void>): Promise<AiReply> {
  await onCall();
  const first = await ask(chat);
  const p1 = check(first, chat);
  if (!p1.serious.length && !p1.minor.length) return first;
  await onCall();
  let second: AiReply;
  try {
    second = await ask(chat, [...p1.serious, ...p1.minor].join(" "));
  } catch (e) {
    if (!p1.serious.length) return first;
    throw e;
  }
  const p2 = check(second, chat);
  if (!p2.serious.length) return second;
  if (!p1.serious.length) return first;
  throw new NoAnswer(`rules broken twice: ${p2.serious.join(" ")}`);
}

/** Writes the AI's reply into the chat. */
export function applyReply(chat: Chat, ai: AiReply): AiReply["reply"]["kind"] {
  const r = ai.reply;
  chat.people = Math.max(chat.people, new Set(ai.people.map(p => p.who.trim().toLowerCase()).filter(Boolean)).size);
  if (r.kind === "question") {
    const options = r.options.map(o => o.trim()).filter(Boolean).slice(0, 4);
    chat.turns.push({ question: r.text.trim(), options, followUp: r.follow_up });
  }
  if (r.kind === "read") {
    if (chat.phase === "checking") chat.revisions += 1;
    chat.read = trimRead(r, chat);
    chat.phase = chat.revisions < CAPS.maxRevisions ? "checking" : "done";
  }
  return r.kind;
}

export const readText = (read: NonNullable<Chat["read"]>) =>
  [read.mirror, read.insight, read.nudge, read.closing].map(s => s.trim()).join(" ");
