import type { ReadReply } from "./engine.js";

export function cleanEmail(v: unknown): string | null {
  const email = typeof v === "string" ? v.trim().toLowerCase() : "";
  return email.length <= 254 && /^[^\s@<>"',;:()[\]\\]+@[^\s@<>"',;:()[\]\\]+\.[^\s@<>"',;:()[\]\\.]{2,}$/.test(email) ? email : null;
}

/**
 * One inbox, one count. name+anything@ reaches name@ at most providers, and Gmail ignores dots.
 * Only for counting: the email itself goes to the address as typed.
 */
export function inboxOf(email: string): string {
  const at = email.lastIndexOf("@");
  let name = email.slice(0, at).replace(/(?!^)\+.*$/, "");
  let host = email.slice(at + 1);
  if (host === "googlemail.com") host = "gmail.com";
  if (host === "gmail.com") name = name.replace(/\./g, "");
  return `${name}@${host}`;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Only the pattern the AI wrote. No quotes and nothing else from the chat. */
export function patternEmail(read: ReadReply, siteUrl: string) {
  const name = read.name.replace(/\s+/g, " ").trim();
  const parts = [`${read.mirror.trim()} ${read.insight.trim()}`, `${read.nudge.trim()} ${read.closing.trim()}`];
  const why = "You got this once because this address was typed in at the end of a Meant2Bae pattern chat.";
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
