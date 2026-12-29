import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { SYSTEM_PROMPT } from "./rules.js";
import { CAPS } from "./limits.js";
import { schemaOf, stageOf, type AiReply } from "./engine.js";
import { NoAnswer, toMessages, type Ask } from "./turn.js";
import { draftInput, draftPrompt, draftSchema, type Drafter } from "./emailDraft.js";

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
    const directive = messages.pop()!.content;
    const request = {
      model: MODEL,
      max_tokens: 6000,
      system: [
        // The rules never change between turns, so after the first call they cost a tenth as much.
        { type: "text" as const, text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" as const } },
        { type: "text" as const, text: `THIS TURN\n${directive}` },
      ],
      messages: messages as Anthropic.MessageParam[],
      output_config: { effort: stage === "ask" ? ("low" as const) : ("medium" as const), format: zodOutputFormat(schemaOf(chat)) },
      // OpenRouter's own setting: Anthropic itself first, and another host of the same model only if it's down.
      provider: { order: ["anthropic"] },
    } satisfies Anthropic.MessageCreateParamsNonStreaming & { provider: unknown };
    // A stuck attempt is dropped and started again, and nothing runs past the time this reply has left.
    const attempt = stage === "ask" || stage === "talk" || stage === "unclear" ? CAPS.attemptMs : CAPS.readAttemptMs;
    const res = await client.messages.parse(request, { timeout: Math.min(attempt, ms), signal: AbortSignal.timeout(ms) });
    if (res.stop_reason !== "end_turn" || !res.parsed_output) throw new NoAnswer(`stopped: ${res.stop_reason}`);
    return res.parsed_output as AiReply;
  };
}

/** Drafts the email parts. One attempt, because there is a plain email to fall back on. */
export function haikuDrafter(client: Anthropic): Drafter {
  return async (chat, read, note, ms = CAPS.emailMs) => {
    const request = {
      model: MODEL,
      max_tokens: 4000,
      system: [{ type: "text" as const, text: draftPrompt(read) }],
      messages: [{ role: "user" as const, content: draftInput(chat, read) + (note ? `\n\nYour last try had problems. Fix them, or leave that part out: ${note}` : "") }],
      output_config: { effort: "medium" as const, format: zodOutputFormat(draftSchema(read)) },
      provider: { order: ["anthropic"] },
    } satisfies Anthropic.MessageCreateParamsNonStreaming & { provider: unknown };
    const res = await client.messages.parse(request, { timeout: Math.min(CAPS.emailAttemptMs, ms), maxRetries: 0, signal: AbortSignal.timeout(ms) });
    if (res.stop_reason !== "end_turn" || !res.parsed_output) throw new NoAnswer(`stopped: ${res.stop_reason}`);
    return res.parsed_output;
  };
}
