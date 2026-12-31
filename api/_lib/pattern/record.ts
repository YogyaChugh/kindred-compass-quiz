import type { ChatLine } from "../destinations.js";
import type { Chat } from "./engine.js";
import type { Said } from "./turn.js";

/** The chat as both sides saw it, in order, from the signed chat state. */
export function transcriptOf(chat: Chat): ChatLine[] {
  const lines: ChatLine[] = [];
  for (const t of chat.turns) {
    lines.push({ from: "meant2bae", text: t.question });
    if (t.answer !== undefined) lines.push({ from: "visitor", text: t.answer });
  }
  if (chat.sent) lines.push({ from: "meant2bae", text: chat.sent });
  for (const a of chat.after) {
    lines.push({ from: "visitor", text: a.you });
    if (a.reply) lines.push({ from: "meant2bae", text: a.reply });
  }
  return lines;
}

/** How the chat stands after this reply. */
export function statusOf(chat: Chat, said: Said): string {
  if (said.support) return "support";
  if (chat.ended) return "ended_insults";
  if (chat.nothing) return "unclear";
  if (said.open) return chat.read ? "pattern_given" : "in_progress";
  return chat.read ? "finished" : "unclear";
}

/**
 * Waits for a save at most `ms`, and never throws. A slow or broken database must not hold
 * up or break a reply; the save carries on in the background if it can.
 */
export function quietly(save: Promise<unknown>, ms: number, what: string): Promise<void> {
  const done = save.then(
    () => undefined,
    () => console.error(`pattern chat: saving ${what} failed`),
  );
  return Promise.race([done, new Promise<void>(r => setTimeout(r, ms))]);
}
