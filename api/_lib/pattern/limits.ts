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
 * memory there would limit nobody. This keeps them in Supabase, behind a function that only
 * the project's secret key can call (supabase/migrations/20261224060000_pattern_chat_limits.sql).
 */
export class SupabaseCounter implements Counter {
  constructor(private url: string, private key: string, private f: typeof fetch = fetch) {}

  async add(key: string, ttlSeconds: number, by = 1) {
    const headers: Record<string, string> = { apikey: this.key, "content-type": "application/json" };
    // The older service_role key is a signed token and has to be sent this way too.
    if (this.key.startsWith("eyJ")) headers.authorization = `Bearer ${this.key}`;
    const res = await this.f(`${this.url.replace(/\/+$/, "")}/rest/v1/rpc/pattern_count`, {
      method: "POST",
      headers,
      body: JSON.stringify({ p_key: key, p_ttl_seconds: ttlSeconds, p_by: by }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`rate limit store ${res.status}`);
    const n = await res.json();
    if (typeof n !== "number") throw new Error("rate limit store gave no count");
    return n;
  }
}

const memory = new MemoryCounter();

/** The names Supabase's Vercel integration fills in. */
export function storeOf(env: Env) {
  const url = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}

/** Null means "live, but no shared store set up": the chat stays off rather than run unlimited. */
export function pickCounter(env: Env): Counter | null {
  const store = storeOf(env);
  if (store) return new SupabaseCounter(store.url, store.key);
  return env.VERCEL ? null : memory;
}
