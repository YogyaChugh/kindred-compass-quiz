import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { cleanSessionUpdate, InputError } from "../_shared/validation.ts";

// Saves a chat's answers, final read and completion time.
// Visitors used to do this straight from the browser, which meant anyone could edit any
// session. Now only this function, with the service role, can write these fields, and
// only the fields listed here.
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const update = cleanSessionUpdate(await req.json());

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const patch: Record<string, unknown> = {};
    if (update.answers) patch.answers = update.answers;
    if (update.analysis !== undefined) patch.analysis = update.analysis;
    if (update.completed) patch.completed_at = new Date().toISOString();
    if (Object.keys(patch).length === 0) return json({ success: true });

    // The final read can be written once; after that only the answers (feedback) can change.
    let query = supabase.from("chat_sessions").update(patch).eq("session_id", update.sessionId);
    if (update.analysis !== undefined || update.completed) query = query.is("completed_at", null);
    const { error } = await query;
    if (error) throw error;

    return json({ success: true });
  } catch (e) {
    if (e instanceof InputError) return json({ error: e.message }, 400);
    console.error("update-session error:", e);
    return json({ error: "Could not save the session" }, 500);
  }
});
