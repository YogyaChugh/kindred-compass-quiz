import { describe, it, expect, vi } from "vitest";
import { createServer } from "node:net";
import { buildMessage, sendMail } from "./_lib/smtp";
import { deliver } from "./_lib/destinations";
import { cleanLeadRequest } from "./_lib/lead";

const msg = {
  fromName: "Teja from Meant2Bae",
  fromEmail: "sender@example.com",
  to: "maya@example.com",
  subject: "Your dating pattern: The Spark Seeker",
  text: "Hello\n.starts with a dot",
  html: "<p>Hello</p>",
};

/** A fake SMTP server that records what it is sent. */
function fakeServer(authOk = true) {
  const seen: string[] = [];
  const server = createServer(sock => {
    sock.setEncoding("utf8");
    let inData = false;
    let data = "";
    sock.write("220 fake ready\r\n");
    sock.on("data", (chunk: string) => {
      if (inData) {
        data += chunk;
        if (data.endsWith("\r\n.\r\n")) {
          inData = false;
          seen.push(`DATA:${data}`);
          sock.write("250 queued\r\n");
        }
        return;
      }
      for (const line of chunk.split("\r\n").filter(Boolean)) {
        seen.push(line);
        if (line.startsWith("EHLO")) sock.write("250-fake\r\n250 AUTH LOGIN\r\n");
        else if (line === "AUTH LOGIN") sock.write("334 VXNlcm5hbWU6\r\n");
        else if (seen.length === 3) sock.write("334 UGFzc3dvcmQ6\r\n");
        else if (seen.length === 4) sock.write(authOk ? "235 ok\r\n" : "535 bad credentials\r\n");
        else if (line.startsWith("MAIL") || line.startsWith("RCPT")) sock.write("250 ok\r\n");
        else if (line === "DATA") {
          inData = true;
          sock.write("354 go\r\n");
        } else if (line === "QUIT") sock.end("221 bye\r\n");
      }
    });
  });
  return new Promise<{ port: number; seen: string[]; close: () => void }>(resolve =>
    server.listen(0, "127.0.0.1", () => {
      const port = (server.address() as { port: number }).port;
      resolve({ port, seen, close: () => server.close() });
    }),
  );
}

describe("gmail sender", () => {
  it("builds a two-part message with safe headers", () => {
    const raw = buildMessage({ ...msg, subject: "Line\r\nBcc: x@y.z" });
    expect(raw).toContain('From: "Teja from Meant2Bae" <sender@example.com>');
    expect(raw).not.toMatch(/^Bcc:/m);
    expect(raw).toContain("Content-Type: text/plain; charset=UTF-8");
    expect(raw).toContain("Content-Type: text/html; charset=UTF-8");
  });

  it("logs in and sends one message", async () => {
    const srv = await fakeServer();
    await sendMail({ host: "127.0.0.1", port: srv.port, user: "sender@example.com", pass: "app-pass", insecure: true }, msg);
    srv.close();
    expect(srv.seen).toContain("MAIL FROM:<sender@example.com>");
    expect(srv.seen).toContain("RCPT TO:<maya@example.com>");
    expect(srv.seen[2]).toBe(Buffer.from("sender@example.com").toString("base64"));
    expect(srv.seen.find(s => s.startsWith("DATA:"))).toContain("Subject: Your dating pattern: The Spark Seeker");
  });

  it("fails cleanly on a wrong password", async () => {
    const srv = await fakeServer(false);
    await expect(
      sendMail({ host: "127.0.0.1", port: srv.port, user: "sender@example.com", pass: "wrong", insecure: true }, msg),
    ).rejects.toThrow(/smtp 535/);
    srv.close();
  });

  it("is used when MAIL_PROVIDER is gmail, sending from GMAIL_EMAIL", async () => {
    const smtp = vi.fn(async () => undefined);
    const lead = cleanLeadRequest({ email: "maya@example.com", variant: "v3", answers: ["x", "A2", "chase", "focus_on_them"] });
    const out = await deliver(lead, { MAIL_PROVIDER: "gmail", GMAIL_EMAIL: "sender@example.com", GMAIL_APP_PASSWORD: "abcd efgh" }, "https://q.example", fetch, smtp);
    expect(out).toEqual({ configured: true, saved: false, sent: true });
    expect(smtp).toHaveBeenCalledWith(
      expect.objectContaining({ host: "smtp.gmail.com", port: 465, user: "sender@example.com", pass: "abcdefgh" }),
      expect.objectContaining({ fromName: "Teja from Meant2Bae", fromEmail: "sender@example.com", to: "maya@example.com" }),
    );
    expect(await deliver(lead, { MAIL_PROVIDER: "gmail", GMAIL_EMAIL: "sender@example.com" }, "https://q.example", fetch, smtp)).toMatchObject({ configured: false });
  });
});
