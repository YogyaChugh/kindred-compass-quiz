import { describe, it, expect, beforeEach } from "vitest";
import { LOCAL_LEADS_KEY, LocalLeadStore, isValidEmail, makeReferralCode } from "./leadStore";
import { captureReferral, inviteLink } from "./referral";

describe("local lead store", () => {
  beforeEach(() => localStorage.clear());

  it("saves a quiz lead with a referral code", async () => {
    const store = new LocalLeadStore(localStorage);
    const lead = await store.save({ email: " Maya@Example.com ", consent: true, source: "quiz", patternKey: "A2/chase/focus_on_them" });
    expect(lead.email).toBe("maya@example.com");
    expect(lead.referralCode).toMatch(/^[a-z0-9]{8}$/);
    expect(JSON.parse(localStorage.getItem(LOCAL_LEADS_KEY)!)).toHaveLength(1);
  });

  it("keeps one record per email and the same referral code on the waitlist step", async () => {
    const store = new LocalLeadStore(localStorage);
    const first = await store.save({ email: "a@b.co", consent: true, source: "quiz" });
    const second = await store.save({ ...first, source: "waitlist" });
    expect(second.referralCode).toBe(first.referralCode);
    expect(second.source).toBe("waitlist");
    expect(JSON.parse(localStorage.getItem(LOCAL_LEADS_KEY)!)).toHaveLength(1);
  });

  it("refuses a bad email or missing consent", async () => {
    const store = new LocalLeadStore(localStorage);
    await expect(store.save({ email: "nope", consent: true, source: "quiz" })).rejects.toThrow();
    await expect(store.save({ email: "a@b.co", consent: false, source: "quiz" })).rejects.toThrow();
  });

  it("validates emails", () => {
    expect(isValidEmail("a@b.co")).toBe(true);
    expect(isValidEmail("a@b")).toBe(false);
    expect(makeReferralCode()).toHaveLength(8);
  });
});

describe("referrals", () => {
  beforeEach(() => sessionStorage.clear());

  it("remembers a valid ref code and ignores junk", () => {
    expect(captureReferral("?ref=abc123")).toBe("abc123");
    expect(captureReferral("")).toBe("abc123");
    sessionStorage.clear();
    expect(captureReferral("?ref=<script>")).toBeNull();
  });

  it("builds an invite link to the quiz", () => {
    expect(inviteLink("abc123", "https://example.com")).toBe("https://example.com/quiz?ref=abc123");
  });
});
