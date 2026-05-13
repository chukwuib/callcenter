// Supervisor actions on a live call:
//   - takeover (admin replaces agent OR joins alongside)
//   - end (terminate)
//   - note (post-action comment with reason + next steps)
// Admin-only. Updates call_logs + logs a call_events row.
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
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const token = authHeader.replace("Bearer ", "");
    const { data: claims, error: authErr } = await supabase.auth.getClaims(token);
    if (authErr || !claims?.claims) return json({ error: "Unauthorized" }, 401);

    const userId = claims.claims.sub as string;
    const userEmail = (claims.claims.email as string | undefined) ?? "admin";

    const { data: isAdmin } = await supabase.rpc("has_role", {
      _user_id: userId,
      _role: "admin",
    });
    if (!isAdmin) return json({ error: "Admin role required" }, 403);

    const body = await req.json().catch(() => ({}));
    const {
      action,
      callId,
      keepAgent,
      reason,
      nextSteps,
      queryType,
      summary,
      targetAgentEmail,
    } = body as {
      action?: "takeover" | "end" | "note" | "reassign";
      callId?: string;
      keepAgent?: boolean;
      reason?: string;
      nextSteps?: string;
      queryType?: string;
      summary?: string;
      targetAgentEmail?: string;
    };

    if (!callId || !["takeover", "end", "note", "reassign"].includes(action ?? "")) {
      return json(
        { error: "Provide callId and action ('takeover' | 'end' | 'note' | 'reassign')" },
        400,
      );
    }

    const { data: call, error: callErr } = await supabase
      .from("call_logs")
      .select("*")
      .eq("id", callId)
      .maybeSingle();
    if (callErr || !call) return json({ error: "Call not found" }, 404);

    const previousAgent = call.agent_email;
    const now = new Date().toISOString();

    // --- NOTE: post-call comment, allowed even after the call has ended.
    // All three fields (reason, queryType, summary) are required so the
    // wrap-up record is always actionable for QA / coaching.
    if (action === "note") {
      const r = reason?.trim();
      const q = queryType?.trim();
      const s = summary?.trim();
      const missing: string[] = [];
      if (!r) missing.push("reason");
      if (!q) missing.push("queryType");
      if (!s) missing.push("summary");
      if (missing.length) {
        return json(
          { error: `Missing required field(s): ${missing.join(", ")}` },
          400,
        );
      }
      await supabase.from("call_events").insert({
        session_id: call.session_id,
        event_type: "supervisor_note",
        payload: {
          admin: userEmail,
          reason: r,
          query_type: q,
          summary: s,
          next_steps: nextSteps?.trim() || null,
          at: now,
        },
      });
      return json({ ok: true, action: "note" });
    }

    if (call.ended_at) return json({ error: "Call already ended" }, 409);

    // --- REASSIGN: hand the live call to a different agent (team lead/manager).
    if (action === "reassign") {
      const target = targetAgentEmail?.trim().toLowerCase();
      if (!target) return json({ error: "Provide targetAgentEmail" }, 400);
      if (target === previousAgent?.toLowerCase()) {
        return json({ error: "Call is already assigned to that agent" }, 409);
      }

      const { data: targetRow } = await supabase
        .from("agent_status")
        .select("agent_email, status")
        .ilike("agent_email", target)
        .maybeSingle();
      if (!targetRow) {
        return json({ error: "Target agent is not registered" }, 404);
      }

      await supabase
        .from("call_logs")
        .update({ agent_email: targetRow.agent_email, status: "reassigned" })
        .eq("id", callId);

      if (previousAgent) {
        await supabase
          .from("agent_status")
          .update({ status: "available", updated_at: now })
          .eq("agent_email", previousAgent);
      }
      await supabase
        .from("agent_status")
        .update({ status: "on-call", last_call_at: now, updated_at: now })
        .eq("agent_email", targetRow.agent_email);

      await supabase.from("call_events").insert({
        session_id: call.session_id,
        event_type: "supervisor_reassigned",
        payload: {
          admin: userEmail,
          previous_agent: previousAgent,
          new_agent: targetRow.agent_email,
          at: now,
        },
      });

      return json({ ok: true, action: "reassign", agent: targetRow.agent_email });
    }

    if (action === "takeover") {
      // Two modes:
      //   keepAgent=true  → admin joins, agent stays (status: supervisor-joined)
      //   keepAgent=false → admin replaces the agent and frees them (default)
      const status = keepAgent ? "supervisor-joined" : "supervisor-takeover";
      const updates: Record<string, unknown> = { status };
      if (!keepAgent) updates.agent_email = userEmail;

      await supabase.from("call_logs").update(updates).eq("id", callId);

      if (!keepAgent && previousAgent) {
        await supabase
          .from("agent_status")
          .update({ status: "available", updated_at: now })
          .eq("agent_email", previousAgent);
      }

      await supabase.from("call_events").insert({
        session_id: call.session_id,
        event_type: keepAgent ? "supervisor_joined" : "supervisor_takeover",
        payload: {
          admin: userEmail,
          previous_agent: previousAgent,
          kept_agent: !!keepAgent,
          at: now,
        },
      });

      return json({ ok: true, action: "takeover", keepAgent: !!keepAgent });
    }

    // action === "end"
    const startedAt = call.started_at ? new Date(call.started_at).getTime() : Date.now();
    const duration = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));

    await supabase
      .from("call_logs")
      .update({
        status: "ended-by-supervisor",
        ended_at: now,
        duration_seconds: duration,
        hangup_cause: "supervisor_terminated",
      })
      .eq("id", callId);

    if (previousAgent) {
      await supabase
        .from("agent_status")
        .update({ status: "available", updated_at: now })
        .eq("agent_email", previousAgent);
    }

    await supabase.from("call_events").insert({
      session_id: call.session_id,
      event_type: "supervisor_ended_call",
      payload: { admin: userEmail, agent: previousAgent, at: now, duration_seconds: duration },
    });

    return json({ ok: true, action: "end", duration_seconds: duration });
  } catch (err) {
    console.error("call-supervisor error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
