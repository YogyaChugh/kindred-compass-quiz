import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { cleanLead, InputError, newReferralCode } from "../_shared/validation.ts";

// Saves an email from the quiz or the waitlist step and returns the visitor's invite code.
// The leads table has no access rules for visitors at all, so the public key in the page
// can't read, list or change emails. Only this function, with the service role, writes.
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const lead = cleanLead(await req.json());

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: existing, error: findError } = await supabase
      .from("leads")
      .select("id, referral_code, source")
      .eq("email", lead.email)
      .maybeSingle();
    if (findError) throw findError;

    if (existing) {
      // An email already on file can move from quiz to waitlist, never back, and keeps its code.
      if (lead.source === "waitlist" && existing.source !== "waitlist") {
        const { error } = await supabase.from("leads").update({ source: "waitlist" }).eq("id", existing.id);
        if (error) throw error;
      }
      return json({ referralCode: existing.referral_code });
    }

    const referralCode = newReferralCode();
    const { error } = await supabase.from("leads").insert({
      email: lead.email,
      source: lead.source,
      consent: true,
      pattern_key: lead.patternKey,
      pattern_name: lead.patternName,
      dating_status: lead.datingStatus,
      answers: lead.answers,
      referral_code: referralCode,
      referred_by: lead.referredBy,
    });
    if (error) throw error;

    return json({ referralCode });
  } catch (e) {
    if (e instanceof InputError) return json({ error: e.message }, 400);
    console.error("capture-lead error:", e);
    return json({ error: "Could not save your email" }, 500);
  }
});
