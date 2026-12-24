/** The firm caps. The server enforces every one of these; the AI can't talk its way past them. */
export const CAPS = {
  minQuestions: 6,
  maxQuestions: 10,
  minPeople: 2,
  minEvidence: 2,
  maxAnswerChars: 500,
  /** Times the read can be redone after "that's not really me". */
  maxRevisions: 1,
  /** Messages they can send after the read. */
  maxAfter: 4,
  /** Requests one chat can make: 10 answers, 4 messages after the read, and a couple of retries on a bad connection. */
  maxTurnsPerChat: 16,
  chatHours: 24,
  maxBodyBytes: 60_000,
};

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
  /** Calls to the AI for the whole site in a day. This is the ceiling on the bill. */
  aiCallsPerDay: num(env.PATTERN_AI_CALLS_PER_DAY, 2000),
});

/** Counts things. Every count disappears by itself after ttlSeconds. */
export interface Counter {
  add(key: string, ttlSeconds: number, by?: number): Promise<number>;
}

/** For localhost and tests: one process, forgotten on restart. */
export class MemoryCounter implements Counter {
  private counts = new Map<string, { n: number; until: number }>();
  constructor(private now: () => number = Date.now) {}

  async add(key: string, ttlSeconds: number, by = 1) {
    const now = this.now();
    if (this.counts.size > 5000) for (const [k, v] of this.counts) if (v.until <= now) this.counts.delete(k);
    const hit = this.counts.get(key);
    const entry = hit && hit.until > now ? hit : { n: 0, until: now + ttlSeconds * 1000 };
    entry.n += by;
    this.counts.set(key, entry);
    return entry.n;
  }
}

/**
 * For the live site. Vercel runs many short-lived copies of the server, so counts kept in
 * memory there would limit nobody. This keeps them in an Upstash Redis database.
 */
export class UpstashCounter implements Counter {
  constructor(private url: string, private token: string, private f: typeof fetch = fetch) {}

  async add(key: string, ttlSeconds: number, by = 1) {
    const res = await this.f(`${this.url.replace(/\/+$/, "")}/multi-exec`, {
      method: "POST",
      headers: { authorization: `Bearer ${this.token}`, "content-type": "application/json" },
      body: JSON.stringify([
        ["INCRBY", key, String(by)],
        ["EXPIRE", key, String(ttlSeconds), "NX"],
      ]),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`rate limit store ${res.status}`);
    const n = ((await res.json()) as { result?: unknown }[])[0]?.result;
    if (typeof n !== "number") throw new Error("rate limit store gave no count");
    return n;
  }
}

const memory = new MemoryCounter();

/** Vercel's Upstash integration uses the KV names; Upstash itself uses the others. */
export function storeOf(env: Env) {
  const url = env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL;
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

/** Null means "live, but no shared store set up": the chat stays off rather than run unlimited. */
export function pickCounter(env: Env): Counter | null {
  const store = storeOf(env);
  if (store) return new UpstashCounter(store.url, store.token);
  return env.VERCEL ? null : memory;
}
