// Queue runner: matches waiting queued_calls to available agents (with the
// queue's required skill, if any). Runs on a cron every 30s. When a match is
// made, the queued_call is flipped to 'dispatching' and the agent is reserved
// (status='busy'). The voice-webhook hold loop then bridges the caller on its
// next poll.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const dispatched: Array<{ session_id: string; agent: string }> = [];

  try {
    // Get the longest-waiting calls first
    const { data: waiting } = await supabase
      .from("queued_calls")
      .select("id, session_id, queue_id, required_skill_id, enqueued_at")
      .eq("status", "waiting")
      .order("enqueued_at", { ascending: true })
      .limit(50);

    for (const q of waiting || []) {
      // Find an available agent matching the required skill (if any)
      let candidateEmails: string[] | null = null;
      if (q.required_skill_id) {
        const { data: rows } = await supabase
          .from("agent_skills")
          .select("agent_email")
          .eq("skill_id", q.required_skill_id);
        candidateEmails = (rows || []).map((r: any) => r.agent_email);
        if (!candidateEmails.length) continue;
      }

      let agentQuery = supabase
        .from("agent_status")
        .select("agent_email, agent_phone")
        .eq("status", "available")
        .order("last_call_at", { ascending: true, nullsFirst: true })
        .limit(1);
      if (candidateEmails) agentQuery = agentQuery.in("agent_email", candidateEmails);

      const { data: agent } = await agentQuery.maybeSingle();
      if (!agent?.agent_phone) continue;

      // Reserve the agent + mark queued_call as dispatching (best-effort optimistic)
      const { error: reserveErr } = await supabase
        .from("agent_status")
        .update({ status: "busy", last_call_at: new Date().toISOString() })
        .eq("agent_email", agent.agent_email)
        .eq("status", "available");
      if (reserveErr) continue;

      const { error: dispatchErr } = await supabase
        .from("queued_calls")
        .update({
          status: "dispatching",
          assigned_agent_email: agent.agent_email,
        })
        .eq("id", q.id)
        .eq("status", "waiting");

      if (dispatchErr) {
        // Roll back the agent reservation
        await supabase
          .from("agent_status")
          .update({ status: "available" })
          .eq("agent_email", agent.agent_email);
        continue;
      }

      dispatched.push({ session_id: q.session_id, agent: agent.agent_email });
    }

    // Time-out long waiters
    const { data: timeoutCandidates } = await supabase
      .from("queued_calls")
      .select("id, session_id, queue_id, enqueued_at")
      .eq("status", "waiting");

    for (const q of timeoutCandidates || []) {
      const { data: queue } = await supabase
        .from("call_queues")
        .select("max_wait_seconds")
        .eq("id", q.queue_id)
        .maybeSingle();
      if (!queue) continue;
      const waited = (Date.now() - new Date(q.enqueued_at).getTime()) / 1000;
      if (waited >= queue.max_wait_seconds) {
        await supabase
          .from("queued_calls")
          .update({ status: "timed_out", ended_at: new Date().toISOString() })
          .eq("id", q.id);
      }
    }

    return new Response(
      JSON.stringify({ ok: true, dispatched }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("queue-runner error", err);
    return new Response(JSON.stringify({ ok: false, error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
