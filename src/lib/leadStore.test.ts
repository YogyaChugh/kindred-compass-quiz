import { describe, it, expect, vi, afterEach } from "vitest";
import { ApiLeadStore, LocalLeadStore, LOCAL_LEADS_KEY, isValidEmail } from "./leadStore";

const lead = { email: " Maya@Example.com ", variant: "v1", patternKey: "A1/no_spark", patternName: "The Spark Seeker", answers: ["a", "A1"] };

afterEach(() => vi.restoreAllMocks());

describe("lead stores", () => {
  it("checks email addresses", () => {
    expect(isValidEmail("maya@example.com")).toBe(true);
    expect(isValidEmail("maya@example")).toBe(false);
    expect(isValidEmail(`${"a".repeat(250)}@b.co`)).toBe(false);
  });

  it("local preview keeps the email in this browser and says nothing was sent", async () => {
    localStorage.clear();
    const out = await new LocalLeadStore().save(lead);
    expect(out.saved).toBe(false);
    expect(out.note).toMatch(/Nothing was sent/);
    expect(JSON.parse(localStorage.getItem(LOCAL_LEADS_KEY)!)[0].email).toBe("maya@example.com");
  });

  it("maps server answers to honest outcomes", async () => {
    const store = new ApiLeadStore();
    const reply = (status: number, body: unknown = {}) =>
      vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
    reply(200, { saved: true, sent: false });
    expect(await store.save(lead)).toEqual({ saved: true, sent: false });
    reply(503);
    expect((await store.save(lead)).note).toMatch(/isn't connected/);
    reply(502);
    expect((await store.save(lead)).saved).toBe(false);
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("offline"));
    expect((await store.save(lead)).note).toMatch(/couldn't reach/);
  });
});
