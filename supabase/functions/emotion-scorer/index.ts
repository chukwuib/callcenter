// Live emotion scorer for the W.A.R. Room.
// For every active call (ended_at IS NULL), pulls the last ~20 events,
// asks Lovable AI (Gemini Flash Lite) for a single tag (green | orange | red)
// + a one-line reason, and writes the result to call_logs.
//
// Designed to be called every ~10s by the front-end (admin only, RLS bypassed
// via service role) OR cheaply on a cron. Falls back to a heuristic when the
// AI gateway is unavailable so the UI is never blank.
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

type Emotion = "green" | "orange" | "red";

interface CallRow {
  id: string;
  session_id: string | null;
  agent_email: string | null;
  caller_number: string | null;
  status: string;
  started_at: string | null;
  emotion: string | null;
  emotion_updated_at: string | null;
}

const MIN_REFRESH_MS = 8_000; // don't re-score the same call more often than this

function heuristic(call: CallRow, events: Array<{ event_type: string | null; payload: unknown }>): { emotion: Emotion; reason: string } {
  const startedAt = call.started_at ? new Date(call.started_at).getTime() : Date.now();
  const durationSec = Math.max(0, (Date.now() - startedAt) / 1000);
  const types = events.map((e) => (e.event_type ?? "").toLowerCase());

  if (types.some((t) => t.includes("escalat") || t.includes("complain") || t.includes("angry") || t.includes("supervisor"))) {
    return { emotion: "red", reason: "Escalation / supervisor signals on the call" };
  }
  if (durationSec > 8 * 60 || types.filter((t) => t.includes("hold")).length >= 2) {
    return { emotion: "orange", reason: "Long call or repeated holds" };
  }
  return { emotion: "green", reason: "Conversation appears stable" };
}

async function scoreWithAI(
  call: CallRow,
  events: Array<{ event_type: string | null; payload: unknown; created_at: string }>,
  apiKey: string,
): Promise<{ emotion: Emotion; reason: string } | null> {
  const compactEvents = events
    .slice(0, 12)
    .map((e) => `${new Date(e.created_at).toISOString()} ${e.event_type ?? "event"} ${JSON.stringify(e.payload ?? {}).slice(0, 160)}`)
    .join("\n");

  const startedAt = call.started_at ? new Date(call.started_at).getTime() : Date.now();
  const durationSec = Math.max(0, Math.round((Date.now() - startedAt) / 1000));

  const prompt = `Live call snapshot:
- session: ${call.session_id ?? "n/a"}
- agent: ${call.agent_email ?? "unassigned"}
- caller: ${call.caller_number ?? "n/a"}
- status: ${call.status}
- duration_seconds: ${durationSec}
Recent events (newest first):
${compactEvents || "(no events yet)"}

Classify the customer's likely emotional state RIGHT NOW.`;

  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash-lite",
        messages: [
          {
            role: "system",
            content:
              "You evaluate the live emotional state of a contact-center customer based on call metadata and event signals. Always answer using the classify_emotion tool. green = calm/positive, orange = mild frustration or risk, red = angry/escalating. Reason must be ONE short sentence (max 12 words).",
          },
          { role: "user", content: prompt },
        ],
        tools: [
          {
            type: "function",
            function: {
              name: "classify_emotion",
              description: "Return the customer's current emotional state.",
              parameters: {
                type: "object",
                properties: {
                  emotion: { type: "string", enum: ["green", "orange", "red"] },
                  reason: { type: "string" },
                },
                required: ["emotion", "reason"],
                additionalProperties: false,
              },
            },
          },
        ],
        tool_choice: { type: "function", function: { name: "classify_emotion" } },
      }),
    });

    if (!res.ok) {
      console.warn("AI gateway non-OK", res.status);
      return null;
    }
    const data = await res.json();
    const args = data?.choices?.[0]?.message?.tool_calls?.[0]?.function?.arguments;
    if (!args) return null;
    const parsed = JSON.parse(args);
    if (!["green", "orange", "red"].includes(parsed.emotion)) return null;
    return { emotion: parsed.emotion as Emotion, reason: String(parsed.reason ?? "").slice(0, 160) };
  } catch (err) {
    console.warn("AI scoring failed", err);
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const url = new URL(req.url);
  // Strip the "/functions/v1/<name>" prefix so we can match clean sub-paths.
  const path = url.pathname.replace(/^\/functions\/v1\/[^/]+/, "") || "/";

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // ---- Auth (shared) — returns a structured diagnostic on failure ----
    const authHeader = req.headers.get("Authorization");
    const authCheck = async (): Promise<
      | { ok: true; userId: string; email: string }
      | { ok: false; status: number; stage: string; error: string }
    > => {
      if (!authHeader?.startsWith("Bearer ")) {
        return { ok: false, status: 401, stage: "auth_header_missing", error: "Missing Bearer token" };
      }
      const token = authHeader.replace("Bearer ", "");
      const { data: userData, error: authErr } = await supabase.auth.getUser(token);
      if (authErr || !userData?.user) {
        return { ok: false, status: 401, stage: "auth_token_invalid", error: authErr?.message ?? "Invalid token" };
      }
      const { data: isAdmin, error: roleErr } = await supabase.rpc("has_role", {
        _user_id: userData.user.id,
        _role: "admin",
      });
      if (roleErr) {
        return { ok: false, status: 500, stage: "auth_role_lookup_failed", error: roleErr.message };
      }
      if (!isAdmin) {
        return { ok: false, status: 403, stage: "auth_role_denied", error: "Admin role required" };
      }
      return { ok: true, userId: userData.user.id, email: userData.user.email ?? "" };
    };

    // ---- /health/auth — always 200 so the client can read the body ----
    if (path === "/health/auth") {
      const result = await authCheck();
      if (!result.ok) {
        return json({ ok: false, stage: result.stage, error: result.error, status: result.status });
      }
      return json({
        ok: true,
        stage: "auth_check_passed",
        user: { id: result.userId, email: result.email, role: "admin" },
      });
    }

    if (req.method !== "POST" && req.method !== "GET") return json({ error: "Method not allowed" }, 405);

    // ---- Default route: score active calls (admin only) ----
    const auth = await authCheck();
    if (!auth.ok) return json({ error: auth.error, stage: auth.stage }, auth.status);

    const { data: activeCalls, error: callsErr } = await supabase
      .from("call_logs")
      .select("id, session_id, agent_email, caller_number, status, started_at, emotion, emotion_updated_at")
      .is("ended_at", null)
      .order("started_at", { ascending: false })
      .limit(40);

    if (callsErr) return json({ error: callsErr.message }, 500);
    if (!activeCalls || activeCalls.length === 0) return json({ ok: true, scored: 0 });

    const apiKey = Deno.env.get("LOVABLE_API_KEY") ?? "";
    const now = Date.now();
    let scored = 0;

    await Promise.all(
      activeCalls.map(async (call) => {
        const last = call.emotion_updated_at ? new Date(call.emotion_updated_at).getTime() : 0;
        if (now - last < MIN_REFRESH_MS) return;

        const { data: events } = await supabase
          .from("call_events")
          .select("event_type, payload, created_at")
          .eq("session_id", call.session_id ?? "")
          .order("created_at", { ascending: false })
          .limit(15);

        let result: { emotion: Emotion; reason: string } | null = null;
        if (apiKey) result = await scoreWithAI(call as CallRow, events ?? [], apiKey);
        if (!result) result = heuristic(call as CallRow, events ?? []);

        await supabase
          .from("call_logs")
          .update({
            emotion: result.emotion,
            emotion_reason: result.reason,
            emotion_score: result.emotion === "green" ? 1 : result.emotion === "orange" ? 2 : 3,
            emotion_updated_at: new Date().toISOString(),
          })
          .eq("id", call.id);
        scored += 1;
      }),
    );

    return json({ ok: true, scored, active: activeCalls.length });
  } catch (err) {
    console.error("emotion-scorer error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
