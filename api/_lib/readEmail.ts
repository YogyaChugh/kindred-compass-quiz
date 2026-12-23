import { sentence, type QuizResult } from "../../src/lib/quiz.js";

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

const COACHING_URL = "https://www.meant2bae.com/coaching";

/** The email a visitor gets with their full read. Plain text and HTML, house colours. */
export function readEmail(result: QuizResult, quizUrl: string) {
  const items = [
    ...(result.alt ? [["Another way to see it", sentence(result.alt)]] : []),
    ["The risk to watch", sentence(result.risk)],
    ["One thing to try this week", sentence(result.helps)],
  ];

  const subject = `Your dating pattern: ${result.name}`;

  const text = [
    `Your dating pattern: ${result.name}`,
    "",
    sentence(result.primary),
    "",
    ...items.flatMap(([label, body]) => [label, body, ""]),
    `Want to work on it with someone? Talk to a Meant2Bae coach: ${COACHING_URL}`,
    "",
    `Take the quiz again: ${quizUrl}`,
    "",
    "You got this because you asked for your read on the Meant2Bae pattern quiz. We only used your email to send it.",
  ].join("\n");

  const html = `<!doctype html>
<html><body style="margin:0;background:#f6f1f0;font-family:Helvetica,Arial,sans-serif;color:#2a1a1f">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f1f0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px">
<tr><td style="font-family:Georgia,serif;font-size:22px;color:#8c1238;padding-bottom:24px">Meant2Bae</td></tr>
<tr><td style="background:#52162b;border-radius:24px;padding:32px;color:#ffffff">
<p style="margin:0;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#e7c9d2">Your dating pattern</p>
<h1 style="margin:8px 0 16px;font-family:Georgia,serif;font-weight:normal;font-size:36px;line-height:1.1">${esc(result.name)}</h1>
<p style="margin:0;font-size:18px;line-height:1.5">${esc(sentence(result.primary))}</p>
</td></tr>
${items
  .map(
    ([label, body]) => `<tr><td style="padding:24px 8px 0">
<p style="margin:0;font-size:13px;letter-spacing:.08em;text-transform:uppercase;color:#7a6a6f">${esc(label)}</p>
<p style="margin:6px 0 0;font-size:18px;line-height:1.5">${esc(body)}</p>
</td></tr>`,
  )
  .join("\n")}
<tr><td style="padding:32px 8px 0">
<a href="${COACHING_URL}" style="display:inline-block;background:#52162b;color:#ffffff;text-decoration:none;border-radius:999px;padding:14px 24px;font-size:16px">Talk to a coach</a>
</td></tr>
<tr><td style="padding:32px 8px 0;font-size:13px;line-height:1.5;color:#7a6a6f">
You got this because you asked for your read on the <a href="${esc(quizUrl)}" style="color:#8c1238">Meant2Bae pattern quiz</a>. We only used your email to send it.
</td></tr>
</table></td></tr></table></body></html>`;

  return { subject, text, html };
}
