import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { QUESTION_MAP } from "../src/lib/questions.js";
import { haiku, nextReply, type Ask } from "./_lib/pattern/ai.js";
import { soundsUnsafe, SUPPORT_TEXT, trimRead, type AiReply, type Chat } from "./_lib/pattern/engine.js";
import { CAPS, pickCounter, rateLimits, type Counter } from "./_lib/pattern/limits.js";
import { fingerprint, open, pickSecret, seal } from "./_lib/pattern/token.js";

/**
 * POST /api/pattern: the dating pattern chat.
 *   { action: "start", name, status }             first question
 *   { action: "answer", chat, answer }            next question, or the read
 *   { action: "confirm", chat, fits, correction } "does this sound like you?", with one redo
 * `chat` is the signed token from the previous reply. Every reply is a View.
 */

const DAY = 24 * 60 * 60;
const COOKIE = "kc_visitor";

export type View =
  | { type: "question"; chat: string; number: number; max: number; text: string; options: string[] }
  | {
      type: "read";
      chat: string;
      name: string;
      text: string;
      evidence: { quote: string; shows: string }[];
      /** True while "does this sound like you?" can still change it. */
      askIfItFits: boolean;
    }
  | { type: "support"; text: string }
  | { type: "done" };

class Stop extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

type Env = Record<string, string | undefined>;
export interface Deps {
  env: Env;
  counter: Counter | null;
  secret: string | null;
  ask: () => Ask;
  now: () => number;
}

const STATUSES = new Map((QUESTION_MAP.q1.options ?? []).map(o => [o.value, o.label]));

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\p{Cc}+/gu, " ").trim().slice(0, max + 1) : "";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });

function visitorOf(request: Request, secret: string): string | null {
  const raw = request.headers.get("cookie")?.split(/;\s*/).find(c => c.startsWith(`${COOKIE}=`));
  return raw ? open<{ v: string }>(raw.slice(COOKIE.length + 1), secret)?.v ?? null : null;
}

/** Browsers send "null" as the origin of some sandboxed pages. */
const hostOf = (origin: string) => {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
};

/** Vercel sets x-real-ip itself; a visitor can't choose it. */
const addressOf = (request: Request) => request.headers.get("x-real-ip") ?? "local";

const viewRead = (chat: Chat, secret: string): View => {
  const r = chat.read!;
  return {
    type: "read",
    chat: seal(chat, secret),
    name: r.name,
    text: [r.mirror, r.insight, r.nudge, r.closing].map(s => s.trim()).join(" "),
    evidence: r.evidence,
    askIfItFits: chat.phase === "checking",
  };
};

/** Puts the AI's reply into the chat and turns it into what the page shows. */
function apply(chat: Chat, ai: AiReply, secret: string): View {
  const r = ai.reply;
  chat.people = Math.max(chat.people, new Set(ai.people.map(p => p.who.trim().toLowerCase()).filter(Boolean)).size);
  if (r.kind === "support") return { type: "support", text: r.text };
  if (r.kind === "question") {
    const options = r.options.map(o => o.trim()).filter(Boolean).slice(0, 4);
    chat.turns.push({ question: r.text.trim(), options, followUp: r.follow_up });
    return { type: "question", chat: seal(chat, secret), number: chat.turns.length, max: CAPS.maxQuestions, text: r.text.trim(), options };
  }
  const redo = chat.phase === "checking";
  chat.read = trimRead(r, chat);
  if (redo) chat.revisions += 1;
  chat.phase = chat.revisions < CAPS.maxRevisions ? "checking" : "done";
  return viewRead(chat, secret);
}

export async function handle(request: Request, deps: Deps): Promise<Response> {
  const headers: Record<string, string> = {};
  try {
    const url = new URL(request.url);
    const origin = request.headers.get("origin");
    if (origin && hostOf(origin) !== url.host) throw new Stop(403, "forbidden");
    if (!(request.headers.get("content-type") ?? "").includes("application/json")) throw new Stop(400, "bad_request");
    const raw = await request.text();
    if (raw.length > CAPS.maxBodyBytes) throw new Stop(413, "too_large");
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(raw);
    } catch {
      throw new Stop(400, "bad_request");
    }
    if (!body || typeof body !== "object") throw new Stop(400, "bad_request");

    const { counter, secret, env, now } = deps;
    if (!counter || !secret) throw new Stop(503, "not_connected");
    const limits = rateLimits(env);
    const today = new Date(now()).toISOString().slice(0, 10);
    const onCall = async () => {
      if ((await counter.add(`pattern:ai:${today}`, DAY)) > limits.aiCallsPerDay) throw new Stop(429, "busy_today");
    };

    if (body.action === "start") {
      const name = clean(body.name, CAPS.maxNameChars);
      const status = STATUSES.get(String(body.status));
      if (!name || name.length > CAPS.maxNameChars || !status) throw new Stop(400, "bad_request");
      if (soundsUnsafe(name)) return json({ type: "support", text: SUPPORT_TEXT } satisfies View);

      let visitor = visitorOf(request, secret);
      if (!visitor) {
        visitor = randomUUID();
        const secure = url.protocol === "https:" ? "; Secure" : "";
        headers["set-cookie"] = `${COOKIE}=${seal({ v: visitor }, secret)}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${2 * DAY}${secure}`;
      }
      const mine = `pattern:visitor:${visitor}:${today}`;
      const address = `pattern:address:${fingerprint(addressOf(request), secret)}:${today}`;
      // One at a time, so a visitor who is already over doesn't use up the limit of people sharing their address.
      if ((await counter.add(mine, DAY)) > limits.chatsPerVisitorPerDay) throw new Stop(429, "chats_used_up");
      if ((await counter.add(address, DAY)) > limits.chatsPerAddressPerDay) throw new Stop(429, "chats_used_up");

      const chat: Chat = { id: randomUUID(), startedAt: now(), name, status, turns: [], people: 0, phase: "asking", revisions: 0 };
      try {
        return json(apply(chat, await nextReply(chat, deps.ask(), onCall), secret), 200, headers);
      } catch (e) {
        // They got nothing, so it doesn't count as one of their chats.
        await Promise.all([mine, address].map(k => counter.add(k, DAY, -1))).catch(() => undefined);
        throw e;
      }
    }

    if (body.action !== "answer" && body.action !== "confirm") throw new Stop(400, "bad_request");
    const chat = open<Chat>(body.chat, secret);
    if (!chat?.turns) throw new Stop(400, "bad_chat");
    if (now() - chat.startedAt > CAPS.chatHours * 3600_000) throw new Stop(410, "chat_expired");

    if (body.action === "answer") {
      const answer = clean(body.answer, CAPS.maxAnswerChars);
      const last = chat.turns[chat.turns.length - 1];
      if (chat.phase !== "asking" || !last || last.answer !== undefined) throw new Stop(400, "bad_chat");
      if (!answer) throw new Stop(400, "empty_answer");
      if (answer.length > CAPS.maxAnswerChars) throw new Stop(400, "answer_too_long");
      if (soundsUnsafe(answer)) return json({ type: "support", text: SUPPORT_TEXT } satisfies View);
      last.answer = answer;
    } else {
      if (chat.phase !== "checking") throw new Stop(400, "bad_chat");
      if (body.fits === true) return json({ type: "done" } satisfies View);
      const correction = clean(body.correction, CAPS.maxAnswerChars);
      if (!correction) throw new Stop(400, "empty_answer");
      if (correction.length > CAPS.maxAnswerChars) throw new Stop(400, "answer_too_long");
      if (soundsUnsafe(correction)) return json({ type: "support", text: SUPPORT_TEXT } satisfies View);
      chat.correction = correction;
    }

    // Counted on the server, so replaying an old step doesn't buy extra turns.
    if ((await counter.add(`pattern:chat:${chat.id}`, DAY)) > CAPS.maxTurnsPerChat) throw new Stop(429, "chat_used_up");
    return json(apply(chat, await nextReply(chat, deps.ask(), onCall), secret));
  } catch (e) {
    if (e instanceof Stop) return json({ error: e.code }, e.status, headers);
    if (e instanceof Anthropic.AuthenticationError || (e instanceof Error && /authentication method|api key/i.test(e.message))) {
      console.error("pattern chat: the Anthropic key is missing or was refused");
      return json({ error: "not_connected" }, 503, headers);
    }
    // Type and status only: never the visitor's words.
    console.error("pattern chat failed:", e instanceof Anthropic.APIError ? `${e.name} ${e.status}` : e instanceof Error ? `${e.name}: ${e.message}` : "unknown");
    return json({ error: "no_answer" }, 502, headers);
  }
}

export function POST(request: Request): Promise<Response> {
  const env = process.env as Env;
  return handle(request, { env, counter: pickCounter(env), secret: pickSecret(env), ask: () => haiku(), now: Date.now });
}

export function GET(): Response {
  return json({ error: "method not allowed" }, 405);
}
