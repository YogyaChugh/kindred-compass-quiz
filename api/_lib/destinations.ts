import type { LeadRequest } from "./lead.js";
import { readEmail } from "./readEmail.js";
import { sendMail, type SmtpOptions } from "./smtp.js";

/**
 * Where a lead is kept and how the read is emailed. Both are picked by server settings
 * (environment variables on Vercel), so they can be swapped without touching the page.
 *
 *   LEAD_STORE=supabase   SUPABASE_URL, SUPABASE_SECRET_KEY (or the older SUPABASE_SERVICE_ROLE_KEY), LEADS_TABLE (default
 *                         "kindred_compass_emails") and CHATS_TABLE (default "kindred_compass_chats"),
 *                         both made by supabase/kindred_compass_emails.sql
 *   MAIL_PROVIDER=gmail   GMAIL_EMAIL, GMAIL_APP_PASSWORD, MAIL_FROM_NAME (default
 *                         "Teja from Meant2Bae"), MAIL_REPLY_TO (optional)
 *   MAIL_PROVIDER=resend  RESEND_API_KEY, MAIL_FROM, MAIL_REPLY_TO (optional)
 *   SITE_URL              the site's own address, for links in the email (optional)
 *
 * With a setting missing, that step is skipped and the page is told so.
 */

type Env = Record<string, string | undefined>;
type Fetch = typeof fetch;

/** One kept address. */
export interface EmailRecord {
  email: string;
  source: "quiz" | "chat";
  patternName: string;
  /** The pattern chat it came from, if any. */
  chatId?: string;
  /** Quiz only. */
  variant?: string | null;
  patternKey?: string | null;
  answers?: string[];
}

/** One line of a saved pattern chat. */
export interface ChatLine {
  from: "meant2bae" | "visitor";
  text: string;
}

/**
 * A pattern chat, saved as it goes. Only the fields given are written, so a later save can
 * add the email or the ending without touching the rest. No IP, location or device.
 */
export interface ChatRecord {
  id: string;
  startedAt?: number;
  lines?: ChatLine[];
  lastReply?: string;
  patternName?: string | null;
  pattern?: unknown;
  /** in_progress, pattern_given, finished, unclear, ended_insults or support. */
  status?: string;
  email?: string;
}

export interface Store {
  name: string;
  save(record: EmailRecord): Promise<void>;
  saveChat(record: ChatRecord): Promise<void>;
}

export const DEFAULT_TABLE = "kindred_compass_emails";
export const DEFAULT_CHATS_TABLE = "kindred_compass_chats";

export interface Mailer {
  name: string;
  send(to: string, msg: { subject: string; text: string; html: string }): Promise<void>;
}

export function pickStore(env: Env, f: Fetch = fetch): Store | null {
  if (env.LEAD_STORE !== "supabase") return null;
  const url = env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY)?.trim();
  const table = env.LEADS_TABLE || DEFAULT_TABLE;
  const chats = env.CHATS_TABLE || DEFAULT_CHATS_TABLE;
  const name = /^[a-z_][a-z0-9_]{0,62}$/;
  if (!url || !key || !name.test(table) || !name.test(chats)) return null;
  // New keys (sb_secret_...) aren't JWTs, so Supabase wants them on apikey alone.
  // The older service_role key is a JWT and goes on both headers.
  const auth: Record<string, string> = key.startsWith("sb_") ? { apikey: key } : { apikey: key, authorization: `Bearer ${key}` };
  // One row per key: a repeat updates only the columns sent.
  const upsert = async (into: string, onConflict: string, row: Record<string, unknown>) => {
    const res = await f(`${url}/rest/v1/${into}?on_conflict=${onConflict}`, {
      method: "POST",
      headers: {
        ...auth,
        "content-type": "application/json",
        prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(row),
    });
    if (!res.ok) throw new Error(`supabase ${res.status}`);
  };
  return {
    name: "supabase",
    // A repeat address keeps its first date and takes the newest pattern.
    save: r =>
      upsert(table, "email", {
        email: r.email,
        source: r.source,
        variant: r.variant ?? null,
        pattern_key: r.patternKey ?? null,
        pattern_name: r.patternName.slice(0, 80),
        answers: r.answers ?? [],
        ...(r.chatId ? { last_chat_id: r.chatId } : {}),
        last_seen_at: new Date().toISOString(),
      }),
    saveChat: r => {
      const row: Record<string, unknown> = { id: r.id, updated_at: new Date().toISOString() };
      if (r.startedAt !== undefined) row.started_at = new Date(r.startedAt).toISOString();
      if (r.lines !== undefined) row.messages = r.lines;
      if (r.lastReply !== undefined) row.last_reply = r.lastReply;
      if (r.patternName !== undefined) row.pattern_name = r.patternName?.slice(0, 80) ?? null;
      if (r.pattern !== undefined) row.pattern = r.pattern ?? null;
      if (r.status !== undefined) row.status = r.status;
      if (r.email !== undefined) row.email = r.email;
      return upsert(chats, "id", row);
    },
  };
}

export function pickMailer(env: Env, f: Fetch = fetch, smtp: typeof sendMail = sendMail): Mailer | null {
  if (env.MAIL_PROVIDER === "gmail") {
    const user = env.GMAIL_EMAIL?.trim();
    const pass = env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "");
    if (!user || !pass) return null;
    const opts: SmtpOptions = { host: "smtp.gmail.com", port: 465, user, pass };
    return {
      name: "gmail",
      send: (to, msg) =>
        smtp(opts, {
          fromName: env.MAIL_FROM_NAME || "Teja from Meant2Bae",
          fromEmail: user,
          to,
          replyTo: env.MAIL_REPLY_TO,
          ...msg,
        }),
    };
  }
  if (env.MAIL_PROVIDER !== "resend") return null;
  const key = env.RESEND_API_KEY;
  const from = env.MAIL_FROM;
  if (!key || !from) return null;
  return {
    name: "resend",
    async send(to, msg) {
      const res = await f("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({
          from,
          to: [to],
          subject: msg.subject,
          text: msg.text,
          html: msg.html,
          ...(env.MAIL_REPLY_TO ? { reply_to: env.MAIL_REPLY_TO } : {}),
        }),
      });
      if (!res.ok) throw new Error(`resend ${res.status}`);
    },
  };
}

export async function deliver(lead: LeadRequest, env: Env, siteUrl: string, f: Fetch = fetch, smtp: typeof sendMail = sendMail) {
  const store = pickStore(env, f);
  const mailer = pickMailer(env, f, smtp);
  let saved = false;
  let sent = false;
  if (store) {
    try {
      await store.save({
        email: lead.email,
        source: "quiz",
        variant: lead.variant,
        patternKey: lead.result.patternPath,
        patternName: lead.result.name,
        answers: lead.answers,
      });
      saved = true;
    } catch (e) {
      console.error("lead store failed:", e instanceof Error ? e.message : e);
    }
  }
  if (mailer) {
    try {
      await mailer.send(lead.email, readEmail(lead.result, `${siteUrl}/${lead.variant}`));
      sent = true;
    } catch (e) {
      console.error("mail send failed:", e instanceof Error ? e.message : e);
    }
  }
  return { configured: Boolean(store || mailer), saved, sent };
}
