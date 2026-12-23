/**
 * Where quiz emails go.
 *
 * By default the page posts to /api/lead, a server function on the same site. The
 * server decides where the email is kept (see api/lead.ts), so no key ever reaches
 * the browser. Set VITE_LEAD_STORE=local for static previews with no server: emails
 * then stay in the visitor's own browser and nothing is sent anywhere.
 *
 * The email is asked for only to deliver the visitor's read. There is no opt-in to
 * newsletters or marketing, so nothing here may be used for that.
 */

export interface LeadInput {
  email: string;
  /** Which design the visitor used: v1, v2 or v3. */
  variant: string;
  patternKey: string;
  patternName: string;
  answers: string[];
  /** Hidden field that people never see. Bots fill it in; the server then refuses the lead. */
  website?: string;
}

export interface SaveOutcome {
  saved: boolean;
  /** True only when the server says the read was emailed. */
  sent?: boolean;
  /** Why nothing was saved, in words the visitor can read. */
  note?: string;
}

export interface LeadStore {
  save(lead: LeadInput): Promise<SaveOutcome>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email: string): boolean {
  const e = email.trim();
  return e.length <= 254 && EMAIL_RE.test(e);
}

export const LOCAL_LEADS_KEY = "kc_leads_v1";

export class LocalLeadStore implements LeadStore {
  constructor(private storage?: Storage) {}

  /** Some sandboxed frames throw on any touch of localStorage, so look it up lazily. */
  private get store(): Storage | undefined {
    try {
      return this.storage ?? globalThis.localStorage;
    } catch {
      return undefined;
    }
  }

  async save({ website, ...input }: LeadInput): Promise<SaveOutcome> {
    if (website) return { saved: false, note: "We couldn't save your email." };
    const email = input.email.trim().toLowerCase();
    try {
      const all = JSON.parse(this.store?.getItem(LOCAL_LEADS_KEY) ?? "[]") as LeadInput[];
      const next = [...all.filter(l => l.email !== email), { ...input, email }];
      this.store?.setItem(LOCAL_LEADS_KEY, JSON.stringify(next));
    } catch {
      // Storage can be full or blocked; the read still shows.
    }
    return { saved: false, note: "This preview keeps your email in this browser only. Nothing was sent." };
  }
}

/** Posts to the site's own /api/lead function. */
export class ApiLeadStore implements LeadStore {
  constructor(private endpoint = "/api/lead") {}

  async save(input: LeadInput): Promise<SaveOutcome> {
    try {
      const res = await fetch(this.endpoint, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ ...input, email: input.email.trim(), website: input.website ?? "" }),
      });
      if (res.ok) {
        const body = (await res.json().catch(() => ({}))) as { saved?: boolean; sent?: boolean };
        return { saved: body.saved === true, sent: body.sent === true };
      }
      if (res.status === 503) {
        return { saved: false, note: "This version isn't connected yet, so your email wasn't saved and nothing was sent." };
      }
      if (res.status === 400) return { saved: false, note: "We couldn't save that email address." };
      return { saved: false, note: "We couldn't save your email just now." };
    } catch {
      return { saved: false, note: "We couldn't reach the server, so your email wasn't saved." };
    }
  }
}

export const leadStore: LeadStore =
  import.meta.env.VITE_LEAD_STORE === "local" ? new LocalLeadStore() : new ApiLeadStore();
