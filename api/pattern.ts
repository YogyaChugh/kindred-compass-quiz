import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { connect, haiku } from "./_lib/pattern/ai.js";
import { applyReply, hear, newChat, nextReply, type Ask, type Said } from "./_lib/pattern/turn.js";
import { soundsUnsafe, SUPPORT_TEXT, type Chat } from "./_lib/pattern/engine.js";
import { CAPS, EMAIL_CAPS, pickCounter, rateLimits, type Counter } from "./_lib/pattern/limits.js";
import { cleanEmail, patternEmail, pickPost, type Post } from "./_lib/pattern/email.js";
import { fingerprint, open, pickSecret, seal } from "./_lib/pattern/token.js";

/**
 * POST /api/pattern: the dating pattern chat.
 *   { text }        their reply to the opener, which starts a chat
 *   { text, chat }  everything they say after that
 *   { email, chat, news }  emails them the pattern they were given
 * `chat` is the signed token from the previous reply. Every reply is a View.
 */

const DAY = 24 * 60 * 60;
const COOKIE = "kc_visitor";

/** `canEmail` is there once they have a pattern and a sender is set up. */
export type View = Said & { chat?: string; canEmail?: true };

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
  /** Null when no AI is connected. */
  ask: Ask | null;
  /** Null when no email sender is set up. */
  post?: Post | null;
  now: () => number;
}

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

    const { counter, secret, env, now, ask } = deps;
    if (!counter || !secret || !ask) throw new Stop(503, "not_connected");
    const limits = rateLimits(env);
    const today = new Date(now()).toISOString().slice(0, 10);
    const onCall = async () => {
      if ((await counter.add(`pattern:ai:${today}`, DAY)) > limits.aiCallsPerDay) throw new Stop(429, "busy_today");
    };

    if (body.email !== undefined) {
      const chat = open<Chat>(body.chat, secret);
      if (!chat?.read) throw new Stop(400, "bad_chat");
      if (now() - chat.startedAt > CAPS.chatDays * DAY * 1000) throw new Stop(410, "chat_expired");
      if (!deps.post) throw new Stop(503, "no_email");
      const email = cleanEmail(body.email);
      if (!email) throw new Stop(400, "bad_email");
      const caps: [string, number][] = [
        [`pattern:mail:chat:${chat.id}`, EMAIL_CAPS.perChat],
        [`pattern:mail:to:${fingerprint(email, secret)}:${today}`, EMAIL_CAPS.perRecipientPerDay],
        [`pattern:mail:from:${fingerprint(addressOf(request), secret)}:${today}`, EMAIL_CAPS.perAddressPerDay],
        [`pattern:mail:${today}`, EMAIL_CAPS.siteWidePerDay],
      ];
      for (const [key, cap] of caps) {
        if ((await counter.add(key, CAPS.chatDays * DAY)) > cap) throw new Stop(429, "email_limit");
      }
      const site = (env.SITE_URL || url.origin).replace(/\/+$/, "");
      const { mailer, keep } = deps.post;
      let kept = false;
      if (body.news === true && keep) {
        kept = await keep(email).then(() => true, () => false);
        if (!kept) console.error("pattern chat: couldn't keep an address");
      }
      try {
        await mailer.send(email, patternEmail(chat.read, site, kept));
      } catch {
        console.error("pattern chat: the email sender failed");
        throw new Stop(502, "email_failed");
      }
      return json({ sent: true });
    }

    const text = clean(body.text, CAPS.maxAnswerChars);
    if (!text) throw new Stop(400, "empty_answer");
    if (text.length > CAPS.maxAnswerChars) throw new Stop(400, "answer_too_long");

    let chat = newChat(randomUUID(), now());
    if (body.chat !== undefined) {
      const saved = open<Chat>(body.chat, secret);
      if (!saved?.turns || !saved.after) throw new Stop(400, "bad_chat");
      chat = saved;
    }
    if (now() - chat.startedAt > CAPS.chatDays * DAY * 1000) throw new Stop(410, "chat_expired");
    if (!hear(chat, text)) throw new Stop(400, "bad_chat");
    if (soundsUnsafe(text)) return json({ messages: [SUPPORT_TEXT], options: [], support: true, open: false } satisfies View);

    const reply = async () => {
      // Counted on the server, so replaying an old step doesn't buy extra turns.
      if ((await counter.add(`pattern:chat:${chat.id}`, CAPS.chatDays * DAY)) > CAPS.maxTurnsPerChat) throw new Stop(429, "chat_used_up");
      const said = applyReply(chat, await nextReply(chat, ask, onCall));
      const view: View = said.support ? said : { ...said, chat: seal(chat, secret), ...(chat.read && deps.post ? { canEmail: true } : {}) };
      return json(view, 200, headers);
    };
    if (body.chat !== undefined) return await reply();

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
    try {
      return await reply();
    } catch (e) {
      // They got nothing, so it doesn't count as one of their chats.
      await Promise.all([mine, address].map(k => counter.add(k, DAY, -1))).catch(() => undefined);
      throw e;
    }
  } catch (e) {
    if (e instanceof Stop) return json({ error: e.code }, e.status, headers);
    // 401 and 403: not allowed in. 402: the AI credits have run out.
    if (e instanceof Anthropic.APIError && [401, 402, 403].includes(e.status ?? 0)) {
      console.error(`pattern chat: the AI account refused us (${e.status}). Check its credits and access.`);
      return json({ error: "not_connected" }, 503, headers);
    }
    // Type and status only: never the visitor's words.
    console.error("pattern chat failed:", e instanceof Anthropic.APIError ? `${e.name} ${e.status}` : e instanceof Error ? `${e.name}: ${e.message}` : "unknown");
    return json({ error: "no_answer" }, 502, headers);
  }
}

export function POST(request: Request): Promise<Response> {
  const env = process.env as Env;
  const ai = connect(env, request.headers.get("x-vercel-oidc-token"));
  return handle(request, { env, counter: pickCounter(env), secret: pickSecret(env), ask: ai && haiku(ai), post: pickPost(env), now: Date.now });
}

export function GET(): Response {
  return json({ error: "method not allowed" }, 405);
}
