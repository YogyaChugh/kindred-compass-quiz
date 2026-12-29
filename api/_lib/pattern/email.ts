import type { ReadReply } from "./engine.js";

const COACHING_URL = "https://www.meant2bae.com/coaching";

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

/** Links, email addresses and phone numbers. Only our own links go in an email. */
export const URL_LIKE = /https?:|www\.|\S@\S|\b[\w-]+\.(com|in|net|org|io|co|me|app|link)\b|\d[\d\s().-]{6,}\d/i;

export interface Email {
  subject: string;
  text: string;
  html: string;
}
/** Each is there only if their own chat backs it (see emailDraft.ts). */
export interface EmailParts {
  moment?: string;
  step?: string;
  question?: string;
}
/** The lines around the parts, in their language. `subject` holds {name}. */
export interface EmailLines {
  subject: string;
  moment: string;
  step: string;
  question: string;
  coach: string;
  again: string;
  why: string;
}

/** None of these assume someone is dating, because plenty of people asking aren't. */
const EN: EmailLines = {
  subject: "{name}: one thing to try this week",
  moment: "The moment to watch for",
  step: "Something to try on your own",
  question: "A question to think about",
  coach: "Talk it through with a coach",
  again: "Start another chat",
  why: "You got this once because this address was typed in at the end of a Meant2Bae pattern chat.",
};
const HINGLISH: EmailLines = {
  subject: "{name}: is hafte try karne ke liye ek cheez",
  moment: "Kis pal pe nazar rakhni hai",
  step: "Khud se try karne ke liye",
  question: "Ek sawaal, sochne ke liye",
  coach: "Coach se baat karo",
  again: "Ek aur chat shuru karo",
  why: "Yeh email isliye aaya kyunki Meant2Bae pattern chat ke end mein yeh address likha gaya tha.",
};
const HINDI: EmailLines = {
  subject: "{name}: इस हफ़्ते आज़माने के लिए एक चीज़",
  moment: "किस पल पर नज़र रखनी है",
  step: "ख़ुद से आज़माने के लिए",
  question: "एक सवाल, सोचने के लिए",
  coach: "कोच से बात करो",
  again: "एक और चैट शुरू करो",
  why: "यह ईमेल इसलिए आया क्योंकि Meant2Bae पैटर्न चैट के आख़िर में यह पता लिखा गया था।",
};

export type Tongue = "en" | "hinglish" | "hindi" | "other";
export function tongueOf(read: ReadReply): Tongue {
  const language = read.lines?.language.trim() ?? "en";
  if (/^en\b/i.test(language)) return "en";
  if (/^hi\b/i.test(language)) return /\p{Script=Devanagari}/u.test(read.mirror) ? "hindi" : "hinglish";
  return "other";
}

/** Ours in English, Hinglish and Hindi. In other languages the AI's, if they're usable, or null. */
export function linesFor(read: ReadReply, theirs?: EmailLines): EmailLines | null {
  const tongue = tongueOf(read);
  if (tongue !== "other") return { en: EN, hinglish: HINGLISH, hindi: HINDI }[tongue];
  if (!theirs) return null;
  const usable = Object.values(theirs).every(s => s.trim() && s.length <= 200 && !URL_LIKE.test(s)) && theirs.subject.split("{name}").length === 2;
  return usable ? theirs : null;
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const page = (name: string, body: string, links: [label: string, url: string][], why: string) => `<!doctype html>
<html><head><meta charset="utf-8"></head><body style="margin:0;background:#fff8f6;font-family:Helvetica,Arial,sans-serif;color:#2b1a20">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="font-family:Georgia,serif;font-size:20px;color:#a3174a;padding-bottom:20px">Meant2Bae</td></tr>
<tr><td style="background:#ffffff;border-radius:22px;padding:28px">
<h1 style="margin:0 0 16px;font-family:Georgia,serif;font-weight:normal;font-size:30px;line-height:1.2;color:#a3174a">${esc(name)}</h1>
${body}
</td></tr>
<tr><td style="padding:20px 8px 0;font-size:15px;line-height:1.8">${links.map(([label, url]) => `<a href="${esc(url)}" style="color:#a3174a">${esc(label)}</a>`).join("<br>")}</td></tr>
<tr><td style="padding:16px 8px 0;font-size:13px;line-height:1.5;color:#7d5a66">${esc(why)}</td></tr>
</table></td></tr></table></body></html>`;
const para = (s: string) => `<p style="margin:0 0 14px;font-size:17px;line-height:1.5">${esc(s)}</p>`;

/** Only the pattern the AI wrote. Goes out when there's nothing better to send. */
export function patternEmail(read: ReadReply, siteUrl: string): Email {
  const name = oneLine(read.name);
  const parts = [`${read.mirror.trim()} ${read.insight.trim()}`, `${read.nudge.trim()} ${read.closing.trim()}`];
  return {
    subject: `Your dating pattern: ${name}`,
    text: [name, ...parts, `Talk again: ${siteUrl}`, EN.why].join("\n\n"),
    html: page(name, parts.map(para).join("\n"), [["Talk again", siteUrl]], EN.why),
  };
}

/** One line on the pattern, then what to do with it. */
export function usefulEmail(read: ReadReply, parts: EmailParts, lines: EmailLines, siteUrl: string): Email {
  const name = oneLine(read.name);
  const mirror = read.mirror.trim();
  const blocks: [label: string, text: string][] = [];
  if (parts.moment) blocks.push([lines.moment, parts.moment]);
  if (parts.step) blocks.push([lines.step, parts.step]);
  if (parts.question) blocks.push([lines.question, parts.question]);
  const html = blocks.map(([label, body]) => `<h2 style="margin:24px 0 6px;font-size:14px;color:#a3174a">${esc(label)}</h2>\n${para(body)}`);
  const text = blocks.map(([label, body]) => `${label}\n${body}`);
  return {
    subject: oneLine(lines.subject.replace("{name}", () => name)),
    text: [name, mirror, ...text, `${lines.coach}: ${COACHING_URL}\n${lines.again}: ${siteUrl}`, lines.why].join("\n\n"),
    html: page(name, [para(mirror), ...html].join("\n"), [[lines.coach, COACHING_URL], [lines.again, siteUrl]], lines.why),
  };
}
