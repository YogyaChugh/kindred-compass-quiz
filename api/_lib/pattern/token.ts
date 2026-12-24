import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * The chat so far travels with the visitor, signed by the server, so nothing has to be stored
 * and nobody can edit their question count or slip in made-up turns.
 */
type Env = Record<string, string | undefined>;

/** Made from the OpenRouter key, which only the server knows, so there's no second secret to set up. */
export function pickSecret(env: Env): string | null {
  if (env.PATTERN_SECRET && env.PATTERN_SECRET.length >= 32) return env.PATTERN_SECRET;
  return env.OPENROUTER_API_KEY ? createHmac("sha256", env.OPENROUTER_API_KEY).update("pattern-chat").digest("hex") : null;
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
