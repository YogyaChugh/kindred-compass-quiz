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

export function inviteLink(code: string, origin: string = window.location.origin): string {
  return `${origin}/quiz?ref=${encodeURIComponent(code)}`;
}
