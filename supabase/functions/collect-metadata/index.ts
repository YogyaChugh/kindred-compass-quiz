import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { deviceType, InputError, isUuid, LIMITS } from "../_shared/validation.ts";

// Records the device type for a new chat session.
// It no longer stores the visitor's IP address or looks up their city: that lookup went
// over plain HTTP to a third party, and the chat promises visitors privacy.
serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { sessionId, userAgent } = await req.json();
    if (!isUuid(sessionId)) throw new InputError("bad session id");
    const ua = typeof userAgent === "string" ? userAgent.slice(0, LIMITS.maxUserAgentChars) : "";

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Only fills a session that has no device yet, so a known session id can't be rewritten.
    const { error } = await supabase
      .from("chat_sessions")
      .update({ user_agent: ua || null, device_type: deviceType(ua) })
      .eq("session_id", sessionId)
      .is("device_type", null);
    if (error) throw error;

    return json({ success: true });
  } catch (e) {
    if (e instanceof InputError) return json({ error: e.message }, 400);
    console.error("collect-metadata error:", e);
    return json({ error: "Could not save metadata" }, 500);
  }
});
