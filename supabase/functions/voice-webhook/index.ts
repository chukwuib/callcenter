// Africa's Talking Voice Callback - Rules-driven router.
//
// Inbound active calls are matched against `routing_rules` (ordered by priority
// ascending, first match wins). Conditions: caller DID, caller-number regex,
// time-of-day window (Africa/Lagos), days-of-week, required skill.
//
// Actions:
//   - sip       : deprecated; falls through to the Ollama AI loop.
//   - agent     : pick available agent with required skill, <Dial phoneNumbers="...">
//                 Falls through to fallback_to_queue_id if none free.
//   - queue     : insert queued_calls row, play hold message, <Redirect> back here
//                 to poll. Once dispatched, we bridge to the assigned agent.
//   - voicemail : <Say> + <Record> + hangup.
//
// Outbound-answered calls hand to the Ollama AI loop - rules apply to inbound only.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const xml = (body: string) =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "application/xml" },
  });

const escapeXml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// ----- Time helpers (Africa/Lagos, UTC+1, no DST) -----
const lagosNow = () => {
  const d = new Date();
  // UTC+1 fixed offset
  return new Date(d.getTime() + 60 * 60 * 1000);
};
const lagosTimeMinutes = () => {
  const d = lagosNow();
  return d.getUTCHours() * 60 + d.getUTCMinutes();
};
const lagosDayOfWeek = () => lagosNow().getUTCDay(); // 0=Sun..6=Sat
const parseTimeToMinutes = (t: string | null | undefined) => {
  if (!t) return null;
  const [h, m] = t.split(":").map((x) => parseInt(x, 10));
  return h * 60 + (m || 0);
};

// ----- Rule matching -----
type Rule = {
  id: string;
  name: string;
  priority: number;
  caller_dids: string[] | null;
  caller_number_pattern: string | null;
  time_start: string | null;
  time_end: string | null;
  days_of_week: number[] | null;
  required_skill_id: string | null;
  action_type: "sip" | "agent" | "queue" | "voicemail";
  sip_uri: string | null;
  queue_id: string | null;
  voicemail_message: string | null;
  fallback_to_queue_id: string | null;
};

const matchesRule = (rule: Rule, ctx: { did: string; caller: string }) => {
  if (rule.caller_dids?.length && !rule.caller_dids.includes(ctx.did)) return false;
  if (rule.caller_number_pattern) {
    try {
      if (!new RegExp(rule.caller_number_pattern).test(ctx.caller)) return false;
    } catch {
      return false;
    }
  }
  if (rule.days_of_week?.length && !rule.days_of_week.includes(lagosDayOfWeek())) return false;
  const start = parseTimeToMinutes(rule.time_start);
  const end = parseTimeToMinutes(rule.time_end);
  if (start !== null && end !== null) {
    const now = lagosTimeMinutes();
    // Support overnight windows (e.g. 22:00 -> 06:00)
    const inWindow = start <= end ? now >= start && now < end : now >= start || now < end;
    if (!inWindow) return false;
  }
  return true;
};

// ----- Find an available agent with optional required skill -----
async function findAvailableAgent(supabase: any, requiredSkillId: string | null) {
  if (requiredSkillId) {
    const { data: skilledRows } = await supabase
      .from("agent_skills")
      .select("agent_email")
      .eq("skill_id", requiredSkillId);
    const emails = (skilledRows || []).map((r: any) => r.agent_email);
    if (!emails.length) return null;
    const { data } = await supabase
      .from("agent_status")
      .select("agent_email, agent_name, agent_phone")
      .in("agent_email", emails)
      .eq("status", "available")
      .order("last_call_at", { ascending: true, nullsFirst: true })
      .limit(1)
      .maybeSingle();
    return data || null;
  }
  const { data } = await supabase
    .from("agent_status")
    .select("agent_email, agent_name, agent_phone")
    .eq("status", "available")
    .order("last_call_at", { ascending: true, nullsFirst: true })
    .limit(1)
    .maybeSingle();
  return data || null;
}

async function bridgeToAgent(
  supabase: any,
  sessionId: string,
  agent: { agent_email: string; agent_name: string | null; agent_phone: string | null },
  calleeNumber: string,
) {
  await supabase.from("call_logs").update({
    agent_email: agent.agent_email,
    status: "routing",
  }).eq("session_id", sessionId);
  await supabase.from("agent_status").update({
    status: "busy",
    last_call_at: new Date().toISOString(),
  }).eq("agent_email", agent.agent_email);

  const greet = `<Say voice="woman">Connecting you to ${escapeXml(agent.agent_name || "an agent")} now.</Say>`;
  const dial = `<Dial phoneNumbers="${escapeXml(agent.agent_phone || "")}" record="true" sequential="true" callerId="${escapeXml(calleeNumber)}"/>`;
  return xml(`${greet}${dial}`);
}

async function enqueueCall(
  supabase: any,
  webhookUrl: string,
  sessionId: string,
  queueId: string,
  callerNumber: string,
  calleeNumber: string,
) {
  const { data: queue } = await supabase
    .from("call_queues")
    .select("id, hold_music_url, hold_message, required_skill_id, max_wait_seconds")
    .eq("id", queueId)
    .maybeSingle();

  if (!queue) {
    return xml(`<Say voice="woman">Sorry, the requested queue is not available.</Say>`);
  }

  // Upsert a queued_calls row (idempotent on session_id while polling)
  await supabase.from("queued_calls").upsert({
    session_id: sessionId,
    queue_id: queue.id,
    caller_number: callerNumber,
    callee_number: calleeNumber,
    required_skill_id: queue.required_skill_id,
    status: "waiting",
  }, { onConflict: "session_id" });

  await supabase.from("call_logs").update({ status: "queued" }).eq("session_id", sessionId);

  // Hold loop: play music or message, then redirect back to webhook to poll.
  const hold = queue.hold_music_url
    ? `<Play url="${escapeXml(queue.hold_music_url)}"/>`
    : `<Say voice="woman">${escapeXml(queue.hold_message)}</Say>`;
  return xml(`${hold}<Redirect>${webhookUrl}</Redirect>`);
}

// If a queued call has been dispatched to an agent, bridge to them now.
async function maybeBridgeQueued(
  supabase: any,
  sessionId: string,
  calleeNumber: string,
) {
  const { data: q } = await supabase
    .from("queued_calls")
    .select("status, assigned_agent_email, queue_id, enqueued_at")
    .eq("session_id", sessionId)
    .maybeSingle();
  if (!q) return null;

  if (q.status === "dispatching" && q.assigned_agent_email) {
    const { data: agent } = await supabase
      .from("agent_status")
      .select("agent_email, agent_name, agent_phone")
      .eq("agent_email", q.assigned_agent_email)
      .maybeSingle();
    if (agent?.agent_phone) {
      await supabase.from("queued_calls").update({
        status: "bridged",
        dispatched_at: new Date().toISOString(),
      }).eq("session_id", sessionId);
      return await bridgeToAgent(supabase, sessionId, agent, calleeNumber);
    }
  }

  // Check max-wait timeout
  const { data: queue } = await supabase
    .from("call_queues")
    .select("max_wait_seconds, hold_music_url, hold_message")
    .eq("id", q.queue_id)
    .maybeSingle();
  if (queue) {
    const waited = (Date.now() - new Date(q.enqueued_at).getTime()) / 1000;
    if (waited >= queue.max_wait_seconds) {
      await supabase.from("queued_calls").update({
        status: "timed_out",
        ended_at: new Date().toISOString(),
      }).eq("session_id", sessionId);
      return xml(`<Say voice="woman">We're sorry, all our agents are still busy. Please try again later. Goodbye.</Say>`);
    }
  }

  return null; // still waiting; caller falls through to a fresh hold loop
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const form = await req.formData().catch(() => null);
    const params: Record<string, string> = {};
    if (form) for (const [k, v] of form.entries()) params[k] = String(v);

    const sessionId = params.sessionId || crypto.randomUUID();
    const callerNumber = params.callerNumber || "unknown";
    const atVoiceNumber = Deno.env.get("AT_VOICE_NUMBER") || "";
    const calleeNumber = params.destinationNumber || atVoiceNumber;
    const isActive = params.isActive === "1";
    const direction = (params.direction || "").toLowerCase();
    const isOutbound = direction === "outbound";

    const webhookUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/voice-webhook`;

    await supabase.from("call_events").insert({
      session_id: sessionId,
      event_type: isActive ? "voice_callback" : "voice_callback_final",
      payload: params,
    });

    // ----- Final callback (call ended) -----
    if (!isActive) {
      await supabase.from("call_logs").update({
        status: params.status || "completed",
        duration_seconds: parseInt(params.durationInSeconds || "0", 10),
        recording_url: params.recordingUrl || null,
        hangup_cause: params.hangupCause || null,
        amount: params.amount ? Number(params.amount) : null,
        currency: params.currency || null,
        ended_at: new Date().toISOString(),
      }).eq("session_id", sessionId);
      await supabase.from("queued_calls").update({
        status: "abandoned",
        ended_at: new Date().toISOString(),
      }).eq("session_id", sessionId).in("status", ["waiting", "dispatching"]);
      return new Response("ok", { status: 200, headers: corsHeaders });
    }

    // ----- Outbound-answered: hand to Ollama AI loop -----
    if (isOutbound) {
      await supabase.from("call_logs").update({
        status: "ai_handling",
        agent_email: "ai@ollama",
      }).eq("session_id", sessionId);
      const turnUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/ai-voice-turn`;
      return xml(`<Redirect>${turnUrl}</Redirect>`);
    }

    // ----- Inbound: poll queued calls first (this hits on hold-loop redirects) -----
    const queuedResp = await maybeBridgeQueued(supabase, sessionId, calleeNumber);
    if (queuedResp) return queuedResp;

    // Upsert call_log for fresh inbound calls
    await supabase.from("call_logs").upsert({
      session_id: sessionId,
      direction: "inbound",
      caller_number: callerNumber,
      callee_number: calleeNumber,
      status: "ringing",
    }, { onConflict: "session_id" });

    // ----- Evaluate routing rules in priority order -----
    const { data: rules } = await supabase
      .from("routing_rules")
      .select("*")
      .eq("is_active", true)
      .order("priority", { ascending: true });

    const ctx = { did: calleeNumber, caller: callerNumber };
    const matched = (rules || []).find((r: Rule) => matchesRule(r, ctx)) as Rule | undefined;

    if (matched) {
      await supabase.from("call_events").insert({
        session_id: sessionId,
        event_type: "rule_matched",
        payload: { rule_id: matched.id, rule_name: matched.name, action: matched.action_type },
      });

      switch (matched.action_type) {
        case "sip": {
          // SIP bridge is disabled for the Ollama + ElevenLabs STT/TTS pipeline.
          // Africa's Talking rejects <Dial><Sip> for this account, so fall through
          // to the local AI loop instead of returning a Dial action.
          break;
        }
        case "agent": {
          const agent = await findAvailableAgent(supabase, matched.required_skill_id);
          if (agent?.agent_phone && agent.agent_phone !== atVoiceNumber) {
            return await bridgeToAgent(supabase, sessionId, agent, calleeNumber);
          }
          if (matched.fallback_to_queue_id) {
            return await enqueueCall(
              supabase,
              webhookUrl,
              sessionId,
              matched.fallback_to_queue_id,
              callerNumber,
              calleeNumber,
            );
          }
          return xml(`<Say voice="woman">All our agents are currently busy. Please try again later.</Say>`);
        }
        case "queue": {
          return await enqueueCall(
            supabase,
            webhookUrl,
            sessionId,
            matched.queue_id!,
            callerNumber,
            calleeNumber,
          );
        }
        case "voicemail": {
          const msg = escapeXml(
            matched.voicemail_message ||
              "We are unable to take your call right now. Please leave a message after the tone.",
          );
          return xml(
            `<Say voice="woman">${msg}</Say>` +
              `<Record finishOnKey="#" maxLength="120" trimSilence="true" playBeep="true"/>`,
          );
        }
      }
    }

    // ----- No matching rule: hand off to Ollama AI loop if configured -----
    const { data: aiCfg } = await supabase
      .from("ai_inbound_configs")
      .select("welcome_greeting, ollama_base_url, ollama_model")
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (aiCfg?.ollama_base_url && aiCfg?.ollama_model) {
      await supabase.from("call_logs").update({
        status: "ai_handling",
        agent_email: "ai@ollama",
      }).eq("session_id", sessionId);
      const turnUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/ai-voice-turn`;
      return xml(`<Redirect>${turnUrl}</Redirect>`);
    }

    const agent = await findAvailableAgent(supabase, null);
    if (agent?.agent_phone && agent.agent_phone !== atVoiceNumber) {
      return await bridgeToAgent(supabase, sessionId, agent, calleeNumber);
    }
    return xml(`<Say voice="woman">All our agents are currently busy. Please try again later.</Say>`);
  } catch (err) {
    console.error("voice-webhook error", err);
    return xml(`<Say voice="woman">A system error occurred. Goodbye.</Say>`);
  }
});
