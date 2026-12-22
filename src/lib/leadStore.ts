/**
 * Where quiz emails go.
 *
 * By default this is a local stand-in: leads are kept in the visitor's own browser
 * (localStorage), so the flow can be built and reviewed without touching the live
 * Supabase project. Set VITE_LEAD_STORE=supabase to send them to the `capture-lead`
 * Edge Function instead. The `leads` table it writes to has no access rules for
 * visitors, so the public key in the page can never read emails back.
 */

export type LeadSource = "quiz" | "waitlist";

export interface LeadInput {
  email: string;
  source: LeadSource;
  consent: boolean;
  patternKey?: string;
  patternName?: string;
  datingStatus?: string;
  answers?: string[];
  referredBy?: string | null;
  /** Hidden field that people never see. Bots fill it in; the server then refuses the lead. */
  website?: string;
}

export interface SavedLead extends LeadInput {
  id: string;
  referralCode: string;
  createdAt: string;
}

export interface LeadStore {
  save(lead: LeadInput): Promise<SavedLead>;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email: string): boolean {
  return EMAIL_RE.test(email.trim());
}

const CODE_CHARS = "abcdefghjkmnpqrstuvwxyz23456789";

export function makeReferralCode(length = 8): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, b => CODE_CHARS[b % CODE_CHARS.length]).join("");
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

  private read(): SavedLead[] {
    try {
      return JSON.parse(this.store?.getItem(LOCAL_LEADS_KEY) ?? "[]");
    } catch {
      return [];
    }
  }

  async save({ website, ...input }: LeadInput): Promise<SavedLead> {
    const email = input.email.trim().toLowerCase();
    if (website) throw new Error("We couldn't save your email. Please try again.");
    if (!isValidEmail(email)) throw new Error("Please enter a valid email address.");
    if (!input.consent) throw new Error("Please tick the box so we can email you.");

    const all = this.read();
    const existing = all.find(l => l.email === email);
    const lead: SavedLead = {
      ...existing,
      ...input,
      email,
      id: existing?.id ?? crypto.randomUUID(),
      referralCode: existing?.referralCode ?? makeReferralCode(),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };
    const next = [...all.filter(l => l.email !== email), lead];
    try {
      this.store?.setItem(LOCAL_LEADS_KEY, JSON.stringify(next));
    } catch {
      // Storage can be full or blocked; the flow still works for this visit.
    }
    return lead;
  }
}

/** Sends leads to the capture-lead Edge Function, which writes with the service role. */
export class SupabaseLeadStore implements LeadStore {
  async save(input: LeadInput): Promise<SavedLead> {
    const email = input.email.trim().toLowerCase();
    if (!isValidEmail(email)) throw new Error("Please enter a valid email address.");
    if (!input.consent) throw new Error("Please tick the box so we can email you.");
    const { supabase } = await import("@/integrations/supabase/client");
    const { data, error } = await supabase.functions.invoke("capture-lead", {
      body: {
        email,
        consent: input.consent,
        source: input.source,
        patternKey: input.patternKey,
        patternName: input.patternName,
        datingStatus: input.datingStatus,
        answers: input.answers,
        referredBy: input.referredBy,
        website: input.website ?? "",
      },
    });
    if (error || !data?.referralCode) throw new Error("We couldn't save your email. Please try again.");
    return {
      ...input,
      email,
      id: data.referralCode,
      referralCode: data.referralCode,
      createdAt: new Date().toISOString(),
    };
  }
}

export const leadStore: LeadStore =
  import.meta.env.VITE_LEAD_STORE === "supabase" ? new SupabaseLeadStore() : new LocalLeadStore();
