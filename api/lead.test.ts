import { describe, it, expect, vi, afterEach } from "vitest";
import { POST } from "./lead";
import { cleanLeadRequest } from "./_lib/lead";
import { deliver } from "./_lib/destinations";
import { readEmail } from "./_lib/readEmail";
import { getResult } from "../src/lib/quiz";

const answers = ["dating_no_luck", "A1", "no_spark", "no_physical"];
const good = { email: " Maya@Example.com ", variant: "v1", answers, patternKey: "x", patternName: "x", website: "" };

const req = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("https://quiz.example/api/lead", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://quiz.example", ...headers },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("lead request checks", () => {
  it("normalises the email and works the read out from the answers", () => {
    const lead = cleanLeadRequest(good);
    expect(lead.email).toBe("maya@example.com");
    expect(lead.result.name).toBe("The Spark Seeker");
  });

  it("turns away bots, bad emails, unknown versions and made-up answers", () => {
    expect(() => cleanLeadRequest({ ...good, website: "spam" })).toThrow();
    expect(() => cleanLeadRequest({ ...good, email: "a@b" })).toThrow();
    expect(() => cleanLeadRequest({ ...good, email: "<x>@y.com" })).toThrow();
    expect(() => cleanLeadRequest({ ...good, variant: "v9" })).toThrow();
    expect(() => cleanLeadRequest({ ...good, answers: ["a", "Z9", "nope"] })).toThrow();
    expect(() => cleanLeadRequest({ ...good, answers: ["a", "<script>", "x"] })).toThrow();
  });
});

describe("POST /api/lead", () => {
  it("says plainly when nothing is connected", async () => {
    const res = await POST(req(good));
    expect(res.status).toBe(503);
    expect(await res.json()).toMatchObject({ saved: false, sent: false, reason: "not_configured" });
  });

  it("refuses other sites, bad bodies and bad input", async () => {
    expect((await POST(req(good, { origin: "https://evil.example" }))).status).toBe(403);
    expect((await POST(req("{not json"))).status).toBe(400);
    expect((await POST(req({ ...good, email: "nope" }))).status).toBe(400);
    expect((await POST(req({ ...good, pad: "x".repeat(5000) }))).status).toBe(413);
  });

  it("saves to Supabase and sends with Resend when both are set, with keys only on the server", async () => {
    vi.stubEnv("LEAD_STORE", "supabase");
    vi.stubEnv("SUPABASE_URL", "https://db.example");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "service-key");
    vi.stubEnv("MAIL_PROVIDER", "resend");
    vi.stubEnv("RESEND_API_KEY", "mail-key");
    vi.stubEnv("MAIL_FROM", "Meant2Bae <hello@mail.example>");
    const calls: { url: string; body: Record<string, unknown> }[] = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (url, init) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return new Response(null, { status: 201 });
    });
    const res = await POST(req(good));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ saved: true, sent: true });
    expect(calls[0].url).toBe("https://db.example/rest/v1/kindred_compass_emails?on_conflict=email");
    expect(calls[0].body).toMatchObject({ email: "maya@example.com", source: "quiz", variant: "v1", pattern_name: "The Spark Seeker" });
    expect(calls[1].url).toBe("https://api.resend.com/emails");
    expect(calls[1].body).toMatchObject({ to: ["maya@example.com"], subject: "Your dating pattern: The Spark Seeker" });
  });

  it("sends a new Supabase secret key on apikey alone, and an older service_role key on both headers", async () => {
    const lead = cleanLeadRequest(good);
    const heads: Record<string, string>[] = [];
    const f = vi.fn(async (_url: string, init: RequestInit) => {
      heads.push(init.headers as Record<string, string>);
      return new Response(null, { status: 201 });
    });
    const base = { LEAD_STORE: "supabase", SUPABASE_URL: "https://db.example" };
    await deliver(lead!, { ...base, SUPABASE_SECRET_KEY: "sb_secret_abc" }, "https://site.example", f as unknown as typeof fetch);
    await deliver(lead!, { ...base, SUPABASE_SERVICE_ROLE_KEY: "eyJ.old.jwt" }, "https://site.example", f as unknown as typeof fetch);
    expect(heads[0].apikey).toBe("sb_secret_abc");
    expect(heads[0].authorization).toBeUndefined();
    expect(heads[1]).toMatchObject({ apikey: "eyJ.old.jwt", authorization: "Bearer eyJ.old.jwt" });
  });

  it("updates an address already on the list instead of adding a second row, and reports a failed send", async () => {
    const lead = cleanLeadRequest(good);
    const seen: RequestInit[] = [];
    const f = vi.fn(async (url: string, init: RequestInit) => {
      if (String(url).includes("rest")) seen.push(init);
      return new Response(null, { status: String(url).includes("rest") ? 201 : 500 });
    });
    const out = await deliver(
      lead,
      { LEAD_STORE: "supabase", SUPABASE_URL: "https://db.example", SUPABASE_SERVICE_ROLE_KEY: "k", MAIL_PROVIDER: "resend", RESEND_API_KEY: "k", MAIL_FROM: "a@b.co" },
      "https://quiz.example",
      f as unknown as typeof fetch,
    );
    expect(out).toEqual({ configured: true, saved: true, sent: false });
    expect((seen[0].headers as Record<string, string>).prefer).toContain("resolution=merge-duplicates");
  });
});

describe("read email", () => {
  it("escapes text and links back to the quiz", () => {
    const result = { ...getResult(answers)!, name: "<b>Name</b>" };
    const mail = readEmail(result, "https://quiz.example/v1");
    expect(mail.html).toContain("&lt;b&gt;Name&lt;/b&gt;");
    expect(mail.html).not.toContain("<b>Name</b>");
    expect(mail.text).toContain("https://quiz.example/v1");
  });
});
