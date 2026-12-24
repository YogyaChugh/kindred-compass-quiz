import { pickMailer, type Mailer } from "../destinations.js";
import type { ReadReply } from "./engine.js";
import { callSupabase, storeOf } from "./limits.js";

type Env = Record<string, string | undefined>;

export interface Post {
  mailer: Mailer;
  /** Keeps the address of someone who ticked the box. Never what they said or their pattern. */
  keep: ((email: string) => Promise<void>) | null;
}

/** Null until a sender is set up (docs/lead-magnet.md). The page then doesn't offer email. */
export function pickPost(env: Env): Post | null {
  const mailer = pickMailer(env);
  if (!mailer) return null;
  const store = storeOf(env);
  return {
    mailer,
    keep: store && (async email => { await callSupabase(store.url, store.key, "pattern_keep_email", { p_email: email }); }),
  };
}

export function cleanEmail(v: unknown): string | null {
  const email = typeof v === "string" ? v.trim().toLowerCase() : "";
  return email.length <= 254 && /^[^\s@<>"',;:()[\]\\]+@[^\s@<>"',;:()[\]\\]+\.[^\s@<>"',;:()[\]\\.]{2,}$/.test(email) ? email : null;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Only the pattern the AI wrote. No quotes and nothing else from the chat. */
export function patternEmail(read: ReadReply, siteUrl: string, keeping: boolean) {
  const name = read.name.replace(/\s+/g, " ").trim();
  const parts = [`${read.mirror.trim()} ${read.insight.trim()}`, `${read.nudge.trim()} ${read.closing.trim()}`];
  const why = `You got this because this address was typed in at the end of a Meant2Bae pattern chat. ${
    keeping ? "You also said we can email you now and then. Reply to this to stop." : "We didn't keep your address."
  }`;
  return {
    subject: `Your dating pattern: ${name}`,
    text: [name, ...parts, `Talk again: ${siteUrl}`, why].join("\n\n"),
    html: `<!doctype html>
<html><body style="margin:0;background:#fff8f6;font-family:Helvetica,Arial,sans-serif;color:#2b1a20">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="font-family:Georgia,serif;font-size:20px;color:#a3174a;padding-bottom:20px">Meant2Bae</td></tr>
<tr><td style="background:#ffffff;border-radius:22px;padding:28px">
<h1 style="margin:0 0 16px;font-family:Georgia,serif;font-weight:normal;font-size:30px;line-height:1.2;color:#a3174a">${esc(name)}</h1>
${parts.map(p => `<p style="margin:0 0 14px;font-size:17px;line-height:1.5">${esc(p)}</p>`).join("\n")}
</td></tr>
<tr><td style="padding:20px 8px 0;font-size:13px;line-height:1.5;color:#7d5a66"><a href="${esc(siteUrl)}" style="color:#a3174a">Talk again</a><br><br>${esc(why)}</td></tr>
</table></td></tr></table></body></html>`,
  };
}
