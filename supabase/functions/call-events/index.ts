// Receives Africa's Talking event notifications (call status, recording, transfer, etc.)
// Updates call_logs and frees the agent on call end.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // AT sends application/x-www-form-urlencoded
    const form = await req.formData().catch(() => null);
    const params: Record<string, string> = {};
    if (form) {
      for (const [k, v] of form.entries()) params[k] = String(v);
    } else {
      try {
        Object.assign(params, await req.json());
      } catch { /* ignore */ }
    }

    const sessionId = params.sessionId || params.session_id;
    const status = params.status || params.callStatus;

    await supabase.from("call_events").insert({
      session_id: sessionId || null,
      event_type: status || "unknown",
      payload: params,
    });

    if (sessionId) {
      const update: Record<string, unknown> = {};
      if (status) update.status = status;
      if (params.durationInSeconds) update.duration_seconds = parseInt(params.durationInSeconds, 10);
      if (params.recordingUrl) update.recording_url = params.recordingUrl;
      if (params.hangupCause) update.hangup_cause = params.hangupCause;
      if (params.amount) update.amount = Number(params.amount);
      if (params.currencyCode) update.currency = params.currencyCode;

      const isTerminal = ["Completed", "Failed", "Busy", "NoAnswer", "completed", "failed"].includes(status || "");
      if (isTerminal) update.ended_at = new Date().toISOString();

      if (Object.keys(update).length > 0) {
        await supabase.from("call_logs").update(update).eq("session_id", sessionId);
      }

      // Free the agent on terminal events
      if (isTerminal) {
        const { data: log } = await supabase
          .from("call_logs")
          .select("agent_email")
          .eq("session_id", sessionId)
          .maybeSingle();
        if (log?.agent_email) {
          await supabase.from("agent_status").update({ status: "available" }).eq("agent_email", log.agent_email);
        }
      }
    }

    return new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("call-events error", err);
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 200, // always 200 so AT does not retry-storm
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
