import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { sessionId, userAgent } = await req.json();
    if (!sessionId) throw new Error("Missing sessionId");

    // Get client IP from headers
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() 
      || req.headers.get("x-real-ip") 
      || "unknown";

    // Detect device type from user agent
    const ua = (userAgent || "").toLowerCase();
    let deviceType = "desktop";
    if (/mobile|android|iphone|ipod/.test(ua)) deviceType = "mobile";
    else if (/tablet|ipad/.test(ua)) deviceType = "tablet";

    // Geolocation via free ip-api.com (no key needed, server-side only)
    let city = null, region = null, country = null;
    try {
      if (ip !== "unknown") {
        const geoRes = await fetch(`http://ip-api.com/json/${ip}?fields=city,regionName,country`);
        if (geoRes.ok) {
          const geo = await geoRes.json();
          city = geo.city || null;
          region = geo.regionName || null;
          country = geo.country || null;
        }
      }
    } catch (e) {
      console.error("Geolocation lookup failed:", e);
    }

    // Update session with metadata using service role
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { error } = await supabase.from("chat_sessions").update({
      ip_address: ip,
      user_agent: userAgent || null,
      device_type: deviceType,
      city,
      region,
      country,
    }).eq("session_id", sessionId);

    if (error) throw error;

    return new Response(JSON.stringify({ success: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("collect-metadata error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
