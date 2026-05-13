// Processes pending contacts in a campaign: dials via Africa's Talking, instructs the
// voice-webhook to bridge to ElevenLabs SIP. Run this manually (or via pg_cron) to
// progress a campaign.
//
// Body: { campaignId: string, action?: "start" | "pause" | "tick" }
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
    if (!username || !apiKey || !fromNumber) {
      return json({ error: "Africa's Talking credentials not configured" }, 500);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json();
    const campaignId: string = body.campaignId;
    const action: string = body.action || "tick";
    if (!campaignId) return json({ error: "campaignId required" }, 400);

    const { data: campaign, error } = await supabase
      .from("outbound_campaigns")
      .select("*")
      .eq("id", campaignId)
      .single();
    if (error || !campaign) return json({ error: "Campaign not found" }, 404);

    if (action === "pause") {
      await supabase.from("outbound_campaigns").update({ status: "paused" }).eq("id", campaignId);
      return json({ success: true, status: "paused" });
    }

    if (action === "start" && campaign.status !== "running") {
      await supabase.from("outbound_campaigns").update({ status: "running" }).eq("id", campaignId);
    }

    if (campaign.status !== "running" && action !== "start") {
      return json({ status: campaign.status, message: "Campaign not running" });
    }

    // How many calls in flight currently?
    const { count: inFlight } = await supabase
      .from("campaign_contacts")
      .select("id", { count: "exact", head: true })
      .eq("campaign_id", campaignId)
      .in("status", ["queued", "calling"]);

    const slotsAvailable = Math.max(0, (campaign.max_concurrent_calls || 1) - (inFlight || 0));
    if (slotsAvailable === 0) {
      return json({ success: true, message: "All slots busy", in_flight: inFlight });
    }

    const { data: pending } = await supabase
      .from("campaign_contacts")
      .select("*")
      .eq("campaign_id", campaignId)
      .eq("status", "pending")
      .limit(slotsAvailable);

    if (!pending || pending.length === 0) {
      // Maybe campaign is done
      const { count: remaining } = await supabase
        .from("campaign_contacts")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", campaignId)
        .in("status", ["pending", "queued", "calling"]);
      if ((remaining || 0) === 0) {
        await supabase.from("outbound_campaigns").update({ status: "completed" }).eq("id", campaignId);
        return json({ success: true, message: "Campaign completed" });
      }
      return json({ success: true, message: "No pending contacts ready" });
    }

    const results: any[] = [];
    for (const contact of pending) {
      try {
        await supabase
          .from("campaign_contacts")
          .update({ status: "queued", attempts: contact.attempts + 1, last_attempt_at: new Date().toISOString() })
          .eq("id", contact.id);

        const params = new URLSearchParams({
          username,
          from: fromNumber,
          to: contact.phone_number,
          // Pass campaign hint via clientRequestId so voice-webhook can route via ElevenLabs
          clientRequestId: `campaign:${campaignId}:${contact.id}`,
        });

        const atRes = await fetch("https://voice.africastalking.com/call", {
          method: "POST",
          headers: { apiKey, "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
          body: params.toString(),
        });
        const atText = await atRes.text();
        let atData: any = {};
        try { atData = JSON.parse(atText); } catch { atData = { raw: atText }; }

        const sessionId = atData?.entries?.[0]?.sessionId || crypto.randomUUID();
        await supabase.from("campaign_calls").insert({
          campaign_id: campaignId,
          contact_id: contact.id,
          session_id: sessionId,
          status: atRes.ok ? "initiated" : "failed",
          outcome: atRes.ok ? null : `AT error ${atRes.status}`,
        });

        if (!atRes.ok) {
          await supabase.from("campaign_contacts").update({ status: "failed" }).eq("id", contact.id);
          await supabase.from("outbound_campaigns")
            .update({ failed_calls: (campaign.failed_calls || 0) + 1 })
            .eq("id", campaignId);
        }

        results.push({ contact: contact.phone_number, ok: atRes.ok, sessionId });
      } catch (e) {
        await supabase.from("campaign_contacts").update({ status: "failed" }).eq("id", contact.id);
        results.push({ contact: contact.phone_number, ok: false, error: String(e) });
      }
    }

    return json({ success: true, dispatched: results.length, results });
  } catch (err) {
    console.error("outbound-campaign-runner error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
