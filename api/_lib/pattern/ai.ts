import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod/v4";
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

/**
 * The email is a few short lines, so a small open model writes it, not the one the chat runs on.
 * It goes through the same OpenRouter key.
 */
export const EMAIL_MODEL = "google/gemma-4-26b-a4b-it";

/** Drafts the email parts in one attempt. Null without a key, and then the plain email goes out. */
export function emailDrafter(env: Record<string, string | undefined>, f: typeof fetch = fetch): Drafter | null {
  const key = env.OPENROUTER_API_KEY;
  if (!key) return null;
  return async (chat, read, note, ms = CAPS.emailMs) => {
    const { $schema: _, ...schema } = z.toJSONSchema(draftSchema(read));
    const res = await f("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: EMAIL_MODEL,
        max_tokens: 1500,
        temperature: 0.7,
        reasoning: { enabled: false },
        messages: [
          { role: "system", content: draftPrompt(read) },
          { role: "user", content: draftInput(chat, read) + (note ? `\n\nYour last try had problems. Fix them, or leave that part out: ${note}` : "") },
        ],
        response_format: { type: "json_schema", json_schema: { name: "email_parts", strict: true, schema } },
        // Many companies host this model. Only ones that don't collect what's sent, and that can fill in our form.
        provider: { data_collection: "deny", require_parameters: true, sort: "latency" },
      }),
      signal: AbortSignal.timeout(Math.min(CAPS.emailAttemptMs, ms)),
    });
    if (!res.ok) throw new NoAnswer(`email model: ${res.status}`);
    const choice = (await res.json())?.choices?.[0];
    const text = choice?.message?.content;
    if (choice?.finish_reason !== "stop" || typeof text !== "string") throw new NoAnswer(`email model stopped: ${choice?.finish_reason}`);
    // Some hosts wrap the form in a code block.
    return draftSchema(read).parse(JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)));
  };
}
