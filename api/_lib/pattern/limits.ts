/** The firm caps. The server enforces every one of these; the AI can't talk its way past them. */
export const CAPS = {
  minQuestions: 6,
  maxQuestions: 10,
  minPeople: 2,
  minEvidence: 2,
  maxAnswerChars: 500,
  /** An answer this long tells us something. A read needs this many of them, or this many words in all. */
  storyWords: 4,
  minStories: 2,
  minWords: 20,
  /** How often a chat may ask how they felt, what they were thinking or why. To them that is one question. */
  maxFeelings: 2,
  /** Questions about one part of their dating life (see AREAS in guide.ts), in all and in a row. */
  maxPerArea: 3,
  maxAreaInRow: 2,
  /** Parts it has heard something about before it may give a pattern: fewer once we know what they did with two people. */
  minAreas: 3,
  minAreasTwoPeople: 2,
  /** From here on, a chat that has only heard about one person asks about someone else, this many times at most. */
  otherPersonBy: 5,
  maxOtherPerson: 2,
  /** Plenty of people have one relationship to talk about, or none. From here on that is enough for an honest ending. */
  onePersonFrom: 7,
  /** With nobody named by now it may stop asking: some have nobody to tell about, some only joke, advertise or test it. */
  nobodyFrom: 5,
  /** Times the read can be redone after "that's not really me". */
  maxRevisions: 1,
  /** Messages they can send after the read. */
  maxAfter: 4,
  /** Requests one chat can make: 10 answers, 4 messages after the read, and a couple of retries on a bad connection. */
  maxTurnsPerChat: 16,
  /** The longest one reply may take, second try included. The page gives up a little later. */
  replyMs: 32_000,
  /** After this long, one attempt is given up and started again: most replies take 2 to 7 seconds. */
  attemptMs: 10_000,
  /** Writing the pattern takes longer than asking a question. */
  readAttemptMs: 15_000,
  /** With less than this left there is no point in starting another. */
  minAttemptMs: 3_000,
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
