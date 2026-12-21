// Input checks shared by the Edge Functions. Plain TypeScript with no Deno imports,
// so the same code is unit-tested from the web app's test suite.

export const LIMITS = {
  maxMessages: 40,
  maxMessageChars: 2000,
  maxNameChars: 40,
  maxAnalysisChars: 4000,
  maxUserAgentChars: 300,
  maxAnswerChars: 200,
  maxAnswers: 12,
  maxEmailChars: 254,
};

export const DATING_STATUSES = [
  "single",
  "dates_not_sticking",
  "seeing_someone",
  "in_relationship",
  "just_ended",
] as const;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CODE_RE = /^[a-z0-9]{4,16}$/;
const PATH_RE = /^[A-Za-z0-9_/]{1,120}$/;

export class InputError extends Error {}

export function isUuid(v: unknown): v is string {
  return typeof v === "string" && UUID_RE.test(v);
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

/**
 * Keeps only user and assistant turns, so a visitor can't slip a "system" message
 * past the Pattern Checker prompt, and caps how much is sent to the model.
 */
export function cleanChatMessages(input: unknown): ChatMessage[] {
  if (!Array.isArray(input)) throw new InputError("messages must be a list");
  const kept = input
    .filter((m): m is ChatMessage =>
      !!m && typeof m === "object" &&
      ((m as ChatMessage).role === "user" || (m as ChatMessage).role === "assistant") &&
      typeof (m as ChatMessage).content === "string")
    .map(m => ({ role: m.role, content: m.content.slice(0, LIMITS.maxMessageChars) }));
  if (kept.length === 0) throw new InputError("no messages");
  return kept.slice(-LIMITS.maxMessages);
}

/** Name and dating status for the prompt, with anything unexpected dropped. */
export function cleanChatAnswers(input: unknown): { name: string; status: string } {
  const a = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const name = typeof a.name === "string"
    ? a.name.replace(/[\r\n"`]/g, " ").trim().slice(0, LIMITS.maxNameChars)
    : "";
  const status = typeof a.q1 === "string" && (DATING_STATUSES as readonly string[]).includes(a.q1) ? a.q1 : "unknown";
  return { name: name || "friend", status };
}

/** Answers saved on a session: short strings only, a dozen at most. */
export function cleanSessionAnswers(input: unknown): Record<string, string> | undefined {
  if (input === undefined || input === null) return undefined;
  if (typeof input !== "object" || Array.isArray(input)) throw new InputError("answers must be an object");
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>).slice(0, LIMITS.maxAnswers)) {
    if (/^[a-z0-9_]{1,32}$/i.test(k) && typeof v === "string") out[k] = v.slice(0, LIMITS.maxAnswerChars);
  }
  return out;
}

export interface SessionUpdate {
  sessionId: string;
  answers?: Record<string, string>;
  analysis?: string;
  completed?: boolean;
}

export function cleanSessionUpdate(input: unknown): SessionUpdate {
  const b = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  if (!isUuid(b.sessionId)) throw new InputError("bad session id");
  const out: SessionUpdate = { sessionId: b.sessionId };
  const answers = cleanSessionAnswers(b.answers);
  if (answers) out.answers = answers;
  if (typeof b.analysis === "string") out.analysis = b.analysis.slice(0, LIMITS.maxAnalysisChars);
  if (b.completed === true) out.completed = true;
  return out;
}

export interface LeadRequest {
  email: string;
  source: "quiz" | "waitlist";
  patternKey: string | null;
  patternName: string | null;
  datingStatus: string | null;
  answers: string[];
  referredBy: string | null;
}

/**
 * Checks a lead from the quiz. `website` is a hidden field people never see;
 * if it is filled in, the request came from a bot.
 */
export function cleanLead(input: unknown): LeadRequest {
  const b = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  if (typeof b.website === "string" && b.website.trim() !== "") throw new InputError("rejected");
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  if (!email || email.length > LIMITS.maxEmailChars || !EMAIL_RE.test(email)) throw new InputError("bad email");
  if (b.consent !== true) throw new InputError("consent required");
  if (b.source !== "quiz" && b.source !== "waitlist") throw new InputError("bad source");
  const str = (v: unknown, re: RegExp) => (typeof v === "string" && re.test(v) ? v : null);
  const answers = Array.isArray(b.answers)
    ? b.answers.filter((a): a is string => typeof a === "string" && /^[A-Za-z0-9_]{1,40}$/.test(a)).slice(0, 6)
    : [];
  return {
    email,
    source: b.source,
    patternKey: str(b.patternKey, PATH_RE),
    patternName: typeof b.patternName === "string" ? b.patternName.slice(0, 60) : null,
    datingStatus: str(b.datingStatus, /^[a-z_]{1,32}$/),
    answers,
    referredBy: str(typeof b.referredBy === "string" ? b.referredBy.toLowerCase() : null, CODE_RE),
  };
}

const CODE_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";

export function newReferralCode(length = 8): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => CODE_CHARS[b % CODE_CHARS.length]).join("");
}

export function deviceType(userAgent: string): "mobile" | "tablet" | "desktop" {
  const ua = userAgent.toLowerCase();
  if (/ipad|tablet/.test(ua)) return "tablet";
  if (/mobile|android|iphone|ipod/.test(ua)) return "mobile";
  return "desktop";
}
