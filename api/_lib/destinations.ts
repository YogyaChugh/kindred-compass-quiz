import type { LeadRequest } from "./lead.js";
import { readEmail } from "./readEmail.js";
import { sendMail, type SmtpOptions } from "./smtp.js";

/**
 * Where a lead is kept and how the read is emailed. Both are picked by server settings
 * (environment variables on Vercel), so they can be swapped without touching the page.
 *
 *   LEAD_STORE=supabase   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, LEADS_TABLE (default "leads")
 *   MAIL_PROVIDER=gmail   GMAIL_EMAIL, GMAIL_APP_PASSWORD, MAIL_FROM_NAME (default
 *                         "Teja from Meant2Bae"), MAIL_REPLY_TO (optional)
 *   MAIL_PROVIDER=resend  RESEND_API_KEY, MAIL_FROM, MAIL_REPLY_TO (optional)
 *   SITE_URL              the site's own address, for links in the email (optional)
 *
 * With a setting missing, that step is skipped and the page is told so.
 */

type Env = Record<string, string | undefined>;
type Fetch = typeof fetch;

export interface Store {
  name: string;
  save(lead: LeadRequest): Promise<void>;
}

export interface Mailer {
  name: string;
  send(to: string, msg: { subject: string; text: string; html: string }): Promise<void>;
}

export function pickStore(env: Env, f: Fetch = fetch): Store | null {
  if (env.LEAD_STORE !== "supabase") return null;
  const url = env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  const table = env.LEADS_TABLE || "leads";
  if (!url || !key || !/^[a-z_][a-z0-9_]{0,62}$/.test(table)) return null;
  return {
    name: "supabase",
    async save(lead) {
      const res = await f(`${url}/rest/v1/${table}`, {
        method: "POST",
        headers: {
          apikey: key,
          authorization: `Bearer ${key}`,
          "content-type": "application/json",
          prefer: "return=minimal",
        },
        body: JSON.stringify({
          email: lead.email,
          variant: lead.variant,
          pattern_key: lead.result.patternPath,
          pattern_name: lead.result.name,
          answers: lead.answers,
        }),
      });
      // 409: this email is already on the list, which is fine.
      if (!res.ok && res.status !== 409) throw new Error(`supabase ${res.status}`);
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
      await store.save(lead);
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
