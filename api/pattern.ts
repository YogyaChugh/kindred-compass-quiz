import { randomUUID } from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { connect, haiku, emailDrafter } from "./_lib/pattern/ai.js";
import { applyReply, hear, newChat, nextReply, type Ask, type Said } from "./_lib/pattern/turn.js";
import { soundsUnsafe, SUPPORT_TEXT, type Chat } from "./_lib/pattern/engine.js";
import { CAPS, EMAIL_CAPS, MemoryCounter, rateLimits } from "./_lib/pattern/limits.js";
import { pickMailer, pickStore, type Mailer, type Store } from "./_lib/destinations.js";
import { cleanEmail, inboxOf } from "./_lib/pattern/email.js";
import { writeEmail, type Drafter } from "./_lib/pattern/emailDraft.js";
import { fingerprint, open, pickSecret, seal } from "./_lib/pattern/token.js";
import { quietly, statusOf, transcriptOf } from "./_lib/pattern/record.js";

/**
 * POST /api/pattern: the dating pattern chat.
 *   { text }        their reply to the opener, which starts a chat
 *   { text, chat }  everything they say after that
 *   { email, chat }  emails them something to do with their pattern, and keeps the address with the
 *                    pattern's name when a store is set
 * `chat` is the signed token from the previous reply. Every reply is a View.
 *
 * With a store set and `noticed: true` (the page showed that the chat is saved), each reply
 * also saves the chat so far, including a chat that ends on the safety check (status
 * "support"). GET says whether chats are saved, so the page can say so first.
 */

/** Longest a reply waits for a save. Replies take 2 to 7 seconds; a save usually well under one. */
const SAVE_WAIT_MS = 800;

const DAY = 24 * 60 * 60;
const COOKIE = "kc_visitor";

/** `canEmail` is there once they have a pattern and a sender is set up; `keepsEmail` when addresses are kept too. */
export type View = Said & { chat?: string; canEmail?: true; keepsEmail?: true };

class Stop extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

type Env = Record<string, string | undefined>;
export interface Deps {
  env: Env;
  counter: MemoryCounter;
  secret: string | null;
  /** Null when no AI is connected. */
  ask: Ask | null;
  /** Writes the useful part of the email. Without it the plain one goes out. */
  draft?: Drafter | null;
  /** Null when no email sender is set up. */
  mailer?: Mailer | null;
  /** On a Vercel preview with no sender: the page shows the email, and nothing is sent or kept. */
  showEmail?: boolean;
  /** Null when addresses aren't kept. */
  store?: Store | null;
  now: () => number;
}

const clean = (v: unknown, max: number) =>
  typeof v === "string" ? v.replace(/\p{Cc}+/gu, " ").trim().slice(0, max + 1) : "";

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });

/** How many chats this browser has started today, from its own signed cookie. */
function startedToday(request: Request, secret: string, today: string): number {
  const raw = request.headers.get("cookie")?.split(/;\s*/).find(c => c.startsWith(`${COOKIE}=`));
  const seen = raw ? open<{ day: string; n: number }>(raw.slice(COOKIE.length + 1), secret) : null;
  return seen?.day === today ? seen.n : 0;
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
    const store = deps.store ?? null;
    // Only chats whose page told the visitor they're saved.
    const keep = Boolean(store) && body.noticed === true;
    if (!secret || !ask) throw new Stop(503, "not_connected");
    const limits = rateLimits(env);
    const today = new Date(now()).toISOString().slice(0, 10);

    if (body.email !== undefined) {
      const chat = open<Chat>(body.chat, secret);
      if (!chat?.read) throw new Stop(400, "bad_chat");
      if (now() - chat.startedAt > CAPS.chatDays * DAY * 1000) throw new Stop(410, "chat_expired");
      if (!deps.mailer && !deps.showEmail) throw new Stop(503, "no_email");
      const email = cleanEmail(body.email);
      if (!email) throw new Stop(400, "bad_email");
      const caps: [string, number][] = [
        [`pattern:mail:chat:${chat.id}`, EMAIL_CAPS.perChat],
        [`pattern:mail:to:${fingerprint(inboxOf(email), secret)}:${today}`, EMAIL_CAPS.perRecipientPerDay],
        [`pattern:mail:from:${fingerprint(addressOf(request), secret)}:${today}`, EMAIL_CAPS.perAddressPerDay],
        [`pattern:mail:${today}`, EMAIL_CAPS.siteWidePerDay],
      ];
      for (const [key, cap] of caps) {
        if (counter.add(key, CAPS.chatDays * DAY) > cap) throw new Stop(429, "email_limit");
      }
      const site = (env.SITE_URL || url.origin).replace(/\/+$/, "");
      if (!deps.mailer) return json({ sent: false, shown: await writeEmail(chat, chat.read, site, deps.draft ?? null) });
      // Keeping the address must never stop the email, so a failed save is only logged.
      const keeping = deps.store
        ? Promise.all([
            deps.store.save({ email, source: "chat", patternName: chat.read.name.replace(/\s+/g, " ").trim(), chatId: chat.id }),
            keep ? deps.store.saveChat({ id: chat.id, email }) : null,
          ])
            .then(() => true)
            .catch(() => {
              console.error("pattern chat: saving the address failed");
              return false;
            })
        : Promise.resolve(false);
      try {
        await deps.mailer.send(email, await writeEmail(chat, chat.read, site, deps.draft ?? null));
      } catch {
        await keeping;
        console.error("pattern chat: the email sender failed");
        throw new Stop(502, "email_failed");
      }
      return json({ sent: true, saved: await keeping });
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
    if (soundsUnsafe(text)) {
      if (keep) {
        const record = { id: chat.id, startedAt: chat.startedAt, lines: [...transcriptOf(chat), { from: "meant2bae" as const, text: SUPPORT_TEXT }], lastReply: SUPPORT_TEXT, status: "support" };
        await quietly(store!.saveChat(record), SAVE_WAIT_MS, "the chat");
      }
      return json({ messages: [SUPPORT_TEXT], options: [], support: true, open: false } satisfies View);
    }

    const reply = async () => {
      // Counted here too, so replaying an old step doesn't buy extra turns.
      if (counter.add(`pattern:chat:${chat.id}`, CAPS.chatDays * DAY) > CAPS.maxTurnsPerChat) throw new Stop(429, "chat_used_up");
      const said = applyReply(chat, await nextReply(chat, ask));
      if (keep) {
        // The help reply isn't kept in the chat state, so it's added here.
        const lines = said.support ? [...transcriptOf(chat), ...said.messages.map(text => ({ from: "meant2bae" as const, text }))] : transcriptOf(chat);
        const record = {
          id: chat.id,
          startedAt: chat.startedAt,
          lines,
          lastReply: said.messages.join("\n"),
          patternName: chat.read?.name.trim() ?? null,
          pattern: chat.read ?? null,
          status: statusOf(chat, said),
        };
        await quietly(store!.saveChat(record), SAVE_WAIT_MS, "the chat");
      }
      const view: View = said.support ? said : { ...said, chat: seal(chat, secret), ...(chat.read && (deps.mailer || deps.showEmail) ? { canEmail: true, ...(deps.store && deps.mailer ? { keepsEmail: true } : {}) } : {}) };
      return json(view, 200, headers);
    };
    if (body.chat !== undefined) return await reply();

    const started = startedToday(request, secret, today);
    if (started >= limits.chatsPerVisitorPerDay) throw new Stop(429, "chats_used_up");
    const address = `pattern:address:${fingerprint(addressOf(request), secret)}:${today}`;
    if (counter.add(address, DAY) > limits.chatsPerAddressPerDay) throw new Stop(429, "chats_used_up");
    const secure = url.protocol === "https:" ? "; Secure" : "";
    headers["set-cookie"] = `${COOKIE}=${seal({ day: today, n: started + 1 }, secret)}; Path=/api; HttpOnly; SameSite=Lax; Max-Age=${2 * DAY}${secure}`;
    try {
      return await reply();
    } catch (e) {
      // They got nothing, so it doesn't count as one of their chats.
      delete headers["set-cookie"];
      counter.add(address, DAY, -1);
      throw e;
    }
  } catch (e) {
    if (e instanceof Stop) return json({ error: e.code }, e.status, headers);
    // OpenRouter answers 403 "Key limit exceeded" once the key has spent its daily limit. It resets at midnight UTC.
    if (e instanceof Anthropic.APIError && e.status === 403 && /limit/i.test(e.message)) return json({ error: "busy_today" }, 429, headers);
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

const memory = new MemoryCounter();

export function POST(request: Request): Promise<Response> {
  const env = process.env as Env;
  const ai = connect(env);
  const mailer = pickMailer(env);
  return handle(request, { env, counter: memory, secret: pickSecret(env), ask: ai && haiku(ai), draft: emailDrafter(env), mailer, showEmail: !mailer && env.VERCEL_ENV === "preview", store: pickStore(env), now: Date.now });
}

/** Whether chats are saved, so the page can tell the visitor before they type. */
export function GET(): Response {
  return json({ saves: Boolean(pickStore(process.env as Env)) });
}
