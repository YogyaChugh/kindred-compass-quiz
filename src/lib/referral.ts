const REF_KEY = "kc_ref";
const REF_RE = /^[a-z0-9]{4,16}$/;

/** Remembers a ?ref= code from the link a friend shared, for this browser session. */
export function captureReferral(search: string = window.location.search): string | null {
  const ref = new URLSearchParams(search).get("ref")?.toLowerCase() ?? null;
  try {
    if (ref && REF_RE.test(ref)) sessionStorage.setItem(REF_KEY, ref);
    return sessionStorage.getItem(REF_KEY);
  } catch {
    return ref && REF_RE.test(ref) ? ref : null;
  }
}

/** A link to the quiz with the visitor's invite code, for hash or normal URLs. */
export function inviteLink(
  code: string,
  origin: string = window.location.origin,
  base: string = import.meta.env.VITE_ROUTER === "hash" ? `${window.location.pathname}#` : "",
): string {
  return `${origin}${base}/quiz?ref=${encodeURIComponent(code)}`;
}
