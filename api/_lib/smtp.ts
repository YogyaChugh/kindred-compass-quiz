import { connect as tlsConnect } from "node:tls";
import { connect as netConnect, type Socket } from "node:net";
import { randomUUID } from "node:crypto";

/**
 * A small SMTP sender for Gmail (smtp.gmail.com, port 465, TLS from the start), so the
 * site needs no extra package. It sends one message with a plain-text and an HTML part.
 * Gmail needs an app password here, not the account's normal password.
 */

export interface SmtpOptions {
  host: string;
  port: number;
  user: string;
  pass: string;
  /** Plain TCP, for tests against a local fake server only. */
  insecure?: boolean;
  timeoutMs?: number;
}

export interface MailMessage {
  fromName: string;
  fromEmail: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
}

const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const wrap = (s: string) => s.replace(/.{1,76}/g, "$&\r\n");
const encodeWord = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
const noBreaks = (s: string) => s.replace(/[\r\n]+/g, " ");

export function buildMessage(m: MailMessage, now = new Date()): string {
  const boundary = `kc-${randomUUID()}`;
  const domain = m.fromEmail.split("@")[1] ?? "localhost";
  const headers = [
    `From: "${noBreaks(encodeWord(m.fromName)).replace(/"/g, "")}" <${m.fromEmail}>`,
    `To: <${m.to}>`,
    ...(m.replyTo ? [`Reply-To: <${m.replyTo}>`] : []),
    `Subject: ${noBreaks(encodeWord(m.subject))}`,
    `Date: ${now.toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: <${randomUUID()}@${domain}>`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  const part = (type: string, body: string) =>
    [`--${boundary}`, `Content-Type: ${type}; charset=UTF-8`, "Content-Transfer-Encoding: base64", "", wrap(b64(body))].join("\r\n");
  return [...headers, "", part("text/plain", m.text), part("text/html", m.html), `--${boundary}--`, ""].join("\r\n");
}

export async function sendMail(opts: SmtpOptions, m: MailMessage): Promise<void> {
  for (const addr of [m.fromEmail, m.to, m.replyTo ?? ""]) {
    if (/[\r\n<>]/.test(addr)) throw new Error("bad address");
  }
  const socket: Socket = opts.insecure
    ? netConnect({ host: opts.host, port: opts.port })
    : tlsConnect({ host: opts.host, port: opts.port, servername: opts.host });
  socket.setEncoding("utf8");
  socket.setTimeout(opts.timeoutMs ?? 10000, () => socket.destroy(new Error("smtp timeout")));

  let buffer = "";
  const waiters: ((line: string) => void)[] = [];
  const failures: ((e: Error) => void)[] = [];
  socket.on("data", (chunk: string) => {
    buffer += chunk;
    // A reply is complete at a line whose 4th character is a space ("250 ok").
    let m: RegExpMatchArray | null;
    while ((m = buffer.match(/^(?:\d{3}-[^\r\n]*\r\n)*\d{3} [^\r\n]*\r\n/))) {
      buffer = buffer.slice(m[0].length);
      waiters.shift()?.(m[0]);
    }
  });
  socket.on("error", e => failures.splice(0).forEach(f => f(e)));
  socket.on("close", () => failures.splice(0).forEach(f => f(new Error("smtp closed"))));

  const reply = () =>
    new Promise<string>((resolve, reject) => {
      waiters.push(resolve);
      failures.push(reject);
    });
  const expect = async (code: number) => {
    const r = await reply();
    if (!r.startsWith(String(code))) throw new Error(`smtp ${r.slice(0, 3)}`);
    return r;
  };
  const cmd = async (line: string, code: number) => {
    const p = expect(code);
    socket.write(`${line}\r\n`);
    return p;
  };

  try {
    await expect(220);
    await cmd("EHLO kindred-compass", 250);
    await cmd("AUTH LOGIN", 334);
    await cmd(b64(opts.user), 334);
    await cmd(b64(opts.pass), 235);
    await cmd(`MAIL FROM:<${m.fromEmail}>`, 250);
    await cmd(`RCPT TO:<${m.to}>`, 250);
    await cmd("DATA", 354);
    const body = buildMessage(m).replace(/^\./gm, "..");
    await cmd(`${body}\r\n.`, 250);
    await cmd("QUIT", 221).catch(() => undefined);
  } finally {
    socket.end();
  }
}
