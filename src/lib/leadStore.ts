/**
 * Where quiz emails go.
 *
 * For now this is a local stand-in: leads are kept in the visitor's own browser
 * (localStorage) so the flow can be built and reviewed without touching the live
 * Supabase project. Before launch, swap `leadStore` for a Supabase-backed store that
 * inserts into the `leads` table described in docs/leads-table.sql, whose access rules
 * let visitors add a row but never read one back.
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
  constructor(private storage: Storage | undefined = globalThis.localStorage) {}

  private read(): SavedLead[] {
    try {
      return JSON.parse(this.storage?.getItem(LOCAL_LEADS_KEY) ?? "[]");
    } catch {
      return [];
    }
  }

  async save(input: LeadInput): Promise<SavedLead> {
    const email = input.email.trim().toLowerCase();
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
      this.storage?.setItem(LOCAL_LEADS_KEY, JSON.stringify(next));
    } catch {
      // Storage can be full or blocked; the flow still works for this visit.
    }
    return lead;
  }
}

export const leadStore: LeadStore = new LocalLeadStore();
