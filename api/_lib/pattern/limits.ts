/** The firm caps. The server enforces every one of these; the AI can't talk its way past them. */
export const CAPS = {
  minQuestions: 6,
  maxQuestions: 10,
  minPeople: 2,
  minEvidence: 2,
  maxAnswerChars: 500,
  /** Questions after the opener that can come with replies to tap. The rest they answer in their own words. */
  maxOptionQuestions: 2,
  /** An answer this short counts as a short one. Two typed in a row, or one "I don't know", and options may appear. */
  shortAnswerWords: 3,
  /** Times the read can be redone after "that's not really me". */
  maxRevisions: 1,
  /** Messages they can send after the read. */
  maxAfter: 4,
  /** Requests one chat can make: 10 answers, 4 messages after the read, and a couple of retries on a bad connection. */
  maxTurnsPerChat: 16,
  /** How long someone can come back to a chat. The browser forgets it after this too. */
  chatDays: 7,
  maxBodyBytes: 60_000,
};

/** For "Email it to me". Low, because anyone can type someone else's address. */
export const EMAIL_CAPS = { perChat: 2, perRecipientPerDay: 2, perAddressPerDay: 6, siteWidePerDay: 300 };

type Env = Record<string, string | undefined>;

const num = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return v && Number.isInteger(n) && n > 0 ? n : fallback;
};

/** Rate limits. Can be changed from server settings without touching the code. */
export const rateLimits = (env: Env) => ({
  chatsPerVisitorPerDay: num(env.PATTERN_CHATS_PER_DAY, 3),
  /** Looser, because phones on one mobile network or a shared office can have the same address. */
  chatsPerAddressPerDay: num(env.PATTERN_CHATS_PER_ADDRESS, 20),
});

/**
 * Counts things in this copy of the server's memory. There is no database, and Vercel can run
 * several copies and restart them, so these counts slow abuse down but can't stop it. The firm
 * ceiling is the daily spending limit on the OpenRouter key (docs/pattern-chat.md).
 */
export class MemoryCounter {
  private counts = new Map<string, { n: number; until: number }>();
  constructor(private now: () => number = Date.now) {}

  add(key: string, ttlSeconds: number, by = 1): number {
    const now = this.now();
    if (this.counts.size > 5000) for (const [k, v] of this.counts) if (v.until <= now) this.counts.delete(k);
    const hit = this.counts.get(key);
    const entry = hit && hit.until > now ? hit : { n: 0, until: now + ttlSeconds * 1000 };
    entry.n += by;
    this.counts.set(key, entry);
    return entry.n;
  }
}
