import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { SYSTEM_PROMPT } from "./rules.js";
import { SCHEMAS, stageOf, type AiReply } from "./engine.js";
import { NoAnswer, toMessages, type Ask } from "./turn.js";

export const MODEL = "claude-haiku-5-5";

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
