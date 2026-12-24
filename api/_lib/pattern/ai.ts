import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { SYSTEM_PROMPT } from "./rules.js";
import { SCHEMAS, stageOf, type AiReply } from "./engine.js";
import { NoAnswer, toMessages, type Ask } from "./turn.js";

interface Connection {
  client: Anthropic;
  model: string;
}

const LIMITS = { timeout: 25_000, maxRetries: 1 };

/**
 * With an Anthropic key, talks to Anthropic. On Vercel without one, goes through Vercel's AI
 * Gateway, which knows the site by the token Vercel adds to every request, so there is no key
 * to create or keep. Null means neither is there.
 */
export function connect(env: Record<string, string | undefined>, vercelToken: string | null): Connection | null {
  if (env.ANTHROPIC_API_KEY) {
    return { client: new Anthropic({ ...LIMITS, apiKey: env.ANTHROPIC_API_KEY }), model: "claude-haiku-5-5" };
  }
  if (env.VERCEL && vercelToken) {
    return {
      client: new Anthropic({ ...LIMITS, apiKey: null, authToken: vercelToken, baseURL: "https://ai-gateway.vercel.sh" }),
      model: "anthropic/claude-haiku-5.5",
    };
  }
  return null;
}

export function haiku({ client, model }: Connection): Ask {
  return async (chat, note) => {
    const stage = stageOf(chat);
    const messages = toMessages(chat, note);
    const directive = messages.pop()!.content;
    const res = await client.messages.parse({
      model,
      max_tokens: 6000,
      system: [
        // The rules never change between turns, so after the first call they cost a tenth as much.
        { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
        { type: "text", text: `THIS TURN\n${directive}` },
      ],
      messages: messages as Anthropic.MessageParam[],
      output_config: { effort: stage === "ask" ? "low" : "medium", format: zodOutputFormat(SCHEMAS[stage]) },
    });
    if (res.stop_reason !== "end_turn" || !res.parsed_output) throw new NoAnswer(`stopped: ${res.stop_reason}`);
    return res.parsed_output as AiReply;
  };
}
