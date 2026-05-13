// Returns caller history for the AI agent. Called as a webhook tool from ElevenLabs.
// Also supports POST with { action: "save", phone_number, transcript, summary, ... } to persist.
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
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json();
    const phone: string = body.phone_number;
    if (!phone) return json({ error: "phone_number required" }, 400);

    const action = body.action || "lookup";

    if (action === "save") {
      // Upsert caller, append conversation
      const { data: existing } = await supabase
        .from("caller_memory")
        .select("*")
        .eq("phone_number", phone)
        .maybeSingle();

      let callerId = existing?.id;
      if (!callerId) {
        const { data: created } = await supabase
          .from("caller_memory")
          .insert({
            phone_number: phone,
            display_name: body.display_name || null,
            preferred_language: body.language || "en",
            notes: body.summary || null,
            total_calls: 1,
            last_call_at: new Date().toISOString(),
          })
          .select("id")
          .single();
        callerId = created?.id;
      } else {
        await supabase
          .from("caller_memory")
          .update({
            total_calls: (existing.total_calls || 0) + 1,
            last_call_at: new Date().toISOString(),
            preferred_language: body.language || existing.preferred_language,
            notes: body.summary || existing.notes,
          })
          .eq("id", callerId);
      }

      if (callerId) {
        await supabase.from("caller_conversations").insert({
          caller_id: callerId,
          session_id: body.session_id || null,
          language: body.language || null,
          transcript: body.transcript || null,
          summary: body.summary || null,
          sentiment: body.sentiment || null,
          outcome: body.outcome || null,
          duration_seconds: body.duration_seconds || null,
        });
      }
      return json({ success: true, caller_id: callerId });
    }

    // Default: lookup
    const { data: caller } = await supabase
      .from("caller_memory")
      .select("*, caller_conversations(summary, language, created_at, outcome)")
      .eq("phone_number", phone)
      .maybeSingle();

    if (!caller) {
      return json({
        is_known_caller: false,
        message: "This is a new caller with no history.",
      });
    }

    const recent = (caller.caller_conversations || [])
      .sort((a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 5);

    return json({
      is_known_caller: true,
      display_name: caller.display_name,
      preferred_language: caller.preferred_language,
      total_calls: caller.total_calls,
      notes: caller.notes,
      recent_conversations: recent.map((r: any) => ({
        date: r.created_at,
        language: r.language,
        summary: r.summary,
        outcome: r.outcome,
      })),
    });
  } catch (err) {
    console.error("caller-memory-webhook error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
