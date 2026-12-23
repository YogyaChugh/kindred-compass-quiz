import { cleanLeadRequest, InputError, MAX_BODY_BYTES } from "./_lib/lead.js";
import { deliver } from "./_lib/destinations.js";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

/**
 * POST /api/lead: the quiz's email step. Keeps the email where LEAD_STORE says and sends
 * the read where MAIL_PROVIDER says. Keys live in server settings only, never in the page.
 */
export async function POST(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const origin = request.headers.get("origin");
  if (origin && new URL(origin).host !== url.host) return json({ error: "forbidden" }, 403);
  if (!(request.headers.get("content-type") ?? "").includes("application/json")) return json({ error: "bad request" }, 400);

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return json({ error: "too large" }, 413);

  let lead;
  try {
    lead = cleanLeadRequest(JSON.parse(raw));
  } catch (e) {
    if (e instanceof InputError || e instanceof SyntaxError) return json({ error: "bad request" }, 400);
    throw e;
  }

  const env = process.env as Record<string, string | undefined>;
  const siteUrl = (env.SITE_URL || url.origin).replace(/\/+$/, "");
  const outcome = await deliver(lead, env, siteUrl);
  if (!outcome.configured) return json({ saved: false, sent: false, reason: "not_configured" }, 503);
  if (!outcome.saved && !outcome.sent) return json({ saved: false, sent: false, reason: "failed" }, 502);
  return json({ saved: outcome.saved, sent: outcome.sent });
}

export function GET(): Response {
  return json({ error: "method not allowed" }, 405);
}
