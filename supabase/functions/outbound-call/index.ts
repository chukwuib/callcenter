// Initiate an outbound call via Africa's Talking Voice API.
// Called by the Agent console.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const username = Deno.env.get("AT_USERNAME");
    const apiKey = Deno.env.get("AT_API_KEY");
    const fromNumber = Deno.env.get("AT_VOICE_NUMBER");
    const env = (Deno.env.get("AT_ENVIRONMENT") || "sandbox").toLowerCase();

    if (!username || !apiKey || !fromNumber) {
      return json({ error: "Africa's Talking credentials not configured" }, 500);
    }

    const body = await req.json().catch(() => ({}));
    const to: string | undefined = body.to;
    const agentEmail: string | undefined = body.agentEmail;

    if (!to || !/^\+\d{7,15}$/.test(to)) {
      return json({ error: "Invalid 'to' phone number. Must be E.164 format (e.g. +234...)." }, 400);
    }

    // Africa's Talking has retired the sandbox voice host (voice.sandbox.africastalking.com
    // no longer resolves in DNS). Only the production voice host is reachable.
    if (env !== "production") {
      return json({
        error: "Africa's Talking sandbox voice is not available (host voice.sandbox.africastalking.com no longer exists). Set AT_ENVIRONMENT=production with live credentials and a live AT voice number to place real outbound calls.",
      }, 400);
    }
    const baseUrl = "https://voice.africastalking.com/call";

    const params = new URLSearchParams({
      username,
      from: fromNumber,
      to,
    });

    const atRes = await fetch(baseUrl, {
      method: "POST",
      headers: {
        apiKey,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: params.toString(),
    });

    const rawText = await atRes.text();
    let atData: any = {};
    try { atData = JSON.parse(rawText); } catch { atData = { raw: rawText }; }
    if (!atRes.ok) {
      console.error("AT outbound error", atRes.status, rawText);
      return json({ error: "Africa's Talking call failed", status: atRes.status, details: atData }, 502);
    }

    // AT response shape: { entries: [{ phoneNumber, sessionId, status }], errorMessage }
    const entry = atData?.entries?.[0];
    const sessionId = entry?.sessionId || crypto.randomUUID();

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    await supabase.from("call_logs").insert({
      session_id: sessionId,
      direction: "outbound",
      caller_number: fromNumber,
      callee_number: to,
      agent_email: agentEmail || null,
      status: entry?.status || "queued",
    });

    if (agentEmail) {
      await supabase.from("agent_status").update({
        status: "busy",
        last_call_at: new Date().toISOString(),
      }).eq("agent_email", agentEmail);
    }

    return json({ success: true, sessionId, atResponse: atData });
  } catch (err) {
    console.error("outbound-call error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
