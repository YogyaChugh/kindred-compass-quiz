import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { SYSTEM_PROMPT } from "./rules.js";
import { check, directive, SCHEMAS, stageOf, type AiReply, type Chat } from "./engine.js";

export const MODEL = "claude-haiku-5-5";

/** Asks the AI once. Swapped for a stand-in in tests. */
export type Ask = (chat: Chat, note?: string) => Promise<AiReply>;

export class NoAnswer extends Error {}

export function toMessages(chat: Chat, note?: string): Anthropic.MessageParam[] {
  const messages: Anthropic.MessageParam[] = [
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

export function haiku(client: Anthropic = new Anthropic({ timeout: 25_000, maxRetries: 1 })): Ask {
  return async (chat, note) => {
    const stage = stageOf(chat);
    const res = await client.messages.parse({
      model: MODEL,
      max_tokens: 6000,
      // The rules never change between turns, so after the first call they cost a tenth as much.
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: toMessages(chat, note),
      output_config: { effort: stage === "ask" ? "low" : "medium", format: zodOutputFormat(SCHEMAS[stage]) },
    });
    if (res.stop_reason !== "end_turn" || !res.parsed_output) throw new NoAnswer(`stopped: ${res.stop_reason}`);
    return res.parsed_output as AiReply;
  };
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
