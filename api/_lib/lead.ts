import { getResult, type QuizResult } from "../../src/lib/quiz.js";

/** A checked request from the quiz's email step. */
export interface LeadRequest {
  email: string;
  variant: "v1" | "v2" | "v3";
  answers: string[];
  result: QuizResult;
}

export class InputError extends Error {}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CODE_RE = /^[A-Za-z0-9_]{1,40}$/;
export const MAX_BODY_BYTES = 4096;

/**
 * Checks the body sent by the page. The read is worked out again here from the answers,
 * so the text that goes into an email never comes from the visitor's request.
 */
export function cleanLeadRequest(input: unknown): LeadRequest {
  const b = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  if (typeof b.website === "string" && b.website.trim() !== "") throw new InputError("rejected");
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !EMAIL_RE.test(email) || /[<>"'\s]/.test(email)) throw new InputError("bad email");
  const variant = b.variant === "v1" || b.variant === "v2" || b.variant === "v3" ? b.variant : null;
  if (!variant) throw new InputError("bad variant");
  if (!Array.isArray(b.answers) || b.answers.length < 3 || b.answers.length > 6) throw new InputError("bad answers");
  const answers = b.answers.map(a => (typeof a === "string" && CODE_RE.test(a) ? a : null));
  if (answers.some(a => a === null)) throw new InputError("bad answers");
  const result = getResult(answers as string[]);
  if (!result) throw new InputError("bad answers");
  return { email, variant, answers: answers as string[], result };
}
