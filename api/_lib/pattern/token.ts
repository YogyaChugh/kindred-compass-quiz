import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { storeOf } from "./limits.js";

/**
 * The chat so far travels with the visitor, signed by the server, so nothing has to be stored
 * and nobody can edit their question count or slip in made-up turns.
 */
const devSecret = randomBytes(32).toString("hex");

type Env = Record<string, string | undefined>;

export function pickSecret(env: Env): string | null {
  if (env.PATTERN_SECRET && env.PATTERN_SECRET.length >= 32) return env.PATTERN_SECRET;
  // Live without one: make it from the rate limit store's token, which only the server knows.
  const store = storeOf(env);
  if (store) return createHmac("sha256", store.token).update("pattern-chat").digest("hex");
  return env.VERCEL ? null : devSecret;
}

const mac = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("base64url");

export function seal(value: unknown, secret: string): string {
  const body = Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
  return `${body}.${mac(body, secret)}`;
}

export function open<T>(token: unknown, secret: string): T | null {
  if (typeof token !== "string") return null;
  const [body, sig, extra] = token.split(".");
  if (!body || !sig || extra !== undefined) return null;
  const want = Buffer.from(mac(body, secret));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** One-way, so visitors' addresses are never kept. */
export const fingerprint = (value: string, secret: string) => mac(`addr:${value}`, secret).slice(0, 24);
