import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { CORE } from "./rules.js";
import { CAPS } from "./limits.js";
import { schemaOf, stageOf, type AiReply } from "./engine.js";
import { NOTE_TAG, NoAnswer, toMessages, type Ask } from "./turn.js";

const MODEL = "anthropic/claude-haiku-5.5";

/** OpenRouter answers in Anthropic's own format, so Anthropic's library works with it as it is. Null without a key. */
export function connect(env: Record<string, string | undefined>): Anthropic | null {
  if (!env.OPENROUTER_API_KEY) return null;
  return new Anthropic({ maxRetries: 1, apiKey: null, authToken: env.OPENROUTER_API_KEY, baseURL: "https://openrouter.ai/api" });
}

export function haiku(client: Anthropic): Ask {
  return async (chat, note, ms = CAPS.replyMs) => {
    const stage = stageOf(chat);
    const messages = toMessages(chat, note);
    const job = messages.pop()!.content;
    const theirs = messages.pop()!.content;
    const ending = stage === "end" || stage === "askOrEnd";
    const request = {
      model: MODEL,
      max_tokens: 6000,
      // The same for every message, so after the first call it costs a tenth as much.
      system: [{ type: "text" as const, text: CORE, cache_control: { type: "ephemeral" as const } }],
      messages: [
        ...(messages as Anthropic.MessageParam[]),
        // What to do now comes last, where the AI heeds it best. Nothing a visitor types can carry this tag (see toMessages).
        { role: "user" as const, content: [{ type: "text" as const, text: theirs }, { type: "text" as const, text: `<${NOTE_TAG}>\n${job}\n</${NOTE_TAG}>` }] },
      ],
      // It thinks hardest about the one message that says what the pattern is.
      output_config: { effort: ending ? ("high" as const) : stage === "talk" ? ("medium" as const) : ("low" as const), format: zodOutputFormat(schemaOf(chat)) },
      // OpenRouter's own setting: Anthropic itself first, and another host of the same model only if it's down.
      provider: { order: ["anthropic"] },
    } satisfies Anthropic.MessageCreateParamsNonStreaming & { provider: unknown };
    // A stuck attempt is dropped and started again, and nothing runs past the time this reply has left.
    const attempt = ending ? CAPS.readAttemptMs : CAPS.attemptMs;
    const res = await client.messages.parse(request, { timeout: Math.min(attempt, ms), signal: AbortSignal.timeout(ms) });
    if (res.stop_reason !== "end_turn" || !res.parsed_output) throw new NoAnswer(`stopped: ${res.stop_reason}`);
    return res.parsed_output as AiReply;
  };
}
