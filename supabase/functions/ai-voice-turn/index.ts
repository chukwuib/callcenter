// AI Voice Turn handler — Africa's Talking calls this when a caller utterance has been recorded.
// Pipeline:
//   1. Fetch the recording from AT.
//   2. Transcribe with ElevenLabs Scribe (scribe_v2).
//   3. Generate the reply with the Ollama Cloud model configured in ai_inbound_configs.
//   4. Synthesize the reply with ElevenLabs TTS, upload the MP3 to UploadThing.
//   5. Return AT XML that <Play>s the MP3 then <Record>s the next caller turn.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { UTApi, UTFile } from "npm:uploadthing@7.4.4/server";

const utToken = Deno.env.get("UPLOADTHING_TOKEN");
const utapi = utToken ? new UTApi({ token: utToken }) : null;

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

const FAREWELL_PHRASES = ["goodbye", "bye bye", "end call", "hang up", "that's all", "thank you bye"];
const DEFAULT_VOICE_ID = "EXAVITQu4vr4xnSDxMaL"; // Sarah — friendly, professional

// Build the AT XML for "play this audio, then record the next user turn".
// Per AT docs the partial-record prompt should be NESTED inside <Record> as a <Say>.
// We keep the AI audio as a sibling <Play> right before <Record>, then nest a tiny
// <Say> inside <Record> so the parser definitively enters partial-recording mode.
const recordTag = (turnUrl: string) =>
  `<Record finishOnKey="0" maxLength="15" timeout="3" trimSilence="true" playBeep="true" callbackUrl="${escapeXml(turnUrl)}">` +
  `<Say voice="woman"> </Say>` +
  `</Record>`;

const STT_LANGUAGE_CODES: Record<string, string> = {
  en: "eng",
  eng: "eng",
  ha: "hau",
  hau: "hau",
  ig: "ibo",
  ibo: "ibo",
  yo: "yor",
  yor: "yor",
};

const recordingUrlCandidates = (url: string) => {
  const clean = url.trim();
  const withoutPartialMarker = clean.replace(/T(\.(?:mp3|wav|m4a|ogg)(?:\?.*)?)$/i, "$1");
  return Array.from(new Set(withoutPartialMarker === clean ? [clean] : [withoutPartialMarker, clean]));
};

async function fetchRecordingAudio(recordingUrl: string) {
  let lastStatus = "not_attempted";
  for (const url of recordingUrlCandidates(recordingUrl)) {
    const audioRes = await fetch(url);
    lastStatus = `${audioRes.status} ${url}`;
    if (!audioRes.ok) continue;
    const mime = audioRes.headers.get("content-type") || "audio/mpeg";
    return { blob: await audioRes.blob(), mime, resolvedUrl: url };
  }
  throw new Error(`fetch recording failed: ${lastStatus}`);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const turnUrl = `${Deno.env.get("SUPABASE_URL")}/functions/v1/ai-voice-turn`;
  const elevenKey = Deno.env.get("ELEVENLABS_API_KEY") || "";

  // ---- helper: ElevenLabs TTS → UploadThing → return public <Play> URL fragment ----
  async function speak(text: string, voiceId: string, sessionId: string): Promise<string> {
    if (!elevenKey) {
      // No TTS key — fall back to AT's built-in <Say>.
      return `<Say voice="woman">${escapeXml(text)}</Say>`;
    }
    try {
      const ttsRes = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}?output_format=mp3_22050_32`,
        {
          method: "POST",
          headers: {
            "xi-api-key": elevenKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            text,
            model_id: "eleven_turbo_v2_5",
            voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.3, use_speaker_boost: true },
          }),
        },
      );
      if (!ttsRes.ok) {
        console.error("TTS failed", ttsRes.status, await ttsRes.text().catch(() => ""));
        return `<Say voice="woman">${escapeXml(text)}</Say>`;
      }
      if (!utapi) {
        console.error("UPLOADTHING_TOKEN not configured");
        return `<Say voice="woman">${escapeXml(text)}</Say>`;
      }
      const audio = await ttsRes.arrayBuffer();
      const fname = `${sessionId}-${crypto.randomUUID()}.mp3`;
      const utf = new UTFile([audio], fname, { type: "audio/mpeg" });
      const result = await utapi.uploadFiles(utf);
      if (result.error || !result.data) {
        console.error("uploadthing upload failed", result.error);
        return `<Say voice="woman">${escapeXml(text)}</Say>`;
      }
      const publicUrl = (result.data as { ufsUrl?: string }).ufsUrl || result.data.url;
      return `<Play url="${escapeXml(publicUrl)}"/>`;
    } catch (e) {
      console.error("speak error", e);
      return `<Say voice="woman">${escapeXml(text)}</Say>`;
    }
  }

  try {
    const form = await req.formData().catch(() => null);
    const params: Record<string, string> = {};
    if (form) for (const [k, v] of form.entries()) params[k] = String(v);

    const sessionId = params.sessionId || crypto.randomUUID();
    const recordingUrl = params.recordingUrl || params.recording_url || "";
    const durationSec = parseInt(params.durationInSeconds || "0", 10);
    const isActive = params.isActive === "1";

    await supabase.from("call_events").insert({
      session_id: sessionId,
      event_type: "ai_voice_turn",
      payload: params,
    });

    const { data: aiCfg } = await supabase
      .from("ai_inbound_configs")
      .select("system_prompt, welcome_greeting, voice_id, ollama_base_url, ollama_api_key, ollama_model, default_language")
      .eq("is_active", true)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const systemPrompt = (aiCfg?.system_prompt ||
      "You are a friendly, professional phone assistant. Keep replies under 2 sentences. Speak naturally for text-to-speech.") +
      "\n\nAlways respond with plain text suitable for text-to-speech. No markdown, no code, no URLs. Keep replies under 2 sentences.";
    const voiceId = aiCfg?.voice_id || DEFAULT_VOICE_ID;
    const sttLanguageCode = STT_LANGUAGE_CODES[(aiCfg?.default_language || "en").toLowerCase()] || undefined;

    async function transcribeRecording(url: string) {
      if (!elevenKey) return { text: "", resolvedUrl: url, error: "missing_elevenlabs_key" };
      try {
        const audio = await fetchRecordingAudio(url);
        const fd = new FormData();
        fd.append(
          "file",
          new File(
            [audio.blob],
            audio.mime.includes("wav") ? "audio.wav" : "audio.mp3",
            { type: audio.mime },
          ),
        );
        fd.append("model_id", "scribe_v2");
        if (sttLanguageCode) fd.append("language_code", sttLanguageCode);

        const sttRes = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
          method: "POST",
          headers: { "xi-api-key": elevenKey },
          body: fd,
        });
        if (!sttRes.ok) {
          const error = await sttRes.text().catch(() => "");
          console.error("Scribe STT failed", sttRes.status, error);
          return { text: "", resolvedUrl: audio.resolvedUrl, error: `stt_${sttRes.status}` };
        }
        const sttData = await sttRes.json();
        return { text: (sttData?.text || "").toString().trim(), resolvedUrl: audio.resolvedUrl, error: "" };
      } catch (e) {
        console.error("transcription error", e);
        return { text: "", resolvedUrl: url, error: e instanceof Error ? e.message : String(e) };
      }
    }

    if (!aiCfg?.ollama_base_url || !aiCfg?.ollama_model) {
      console.error("Ollama not configured");
      const say = await speak("The assistant is not configured. Goodbye.", voiceId, sessionId);
      return xml(`${say}<Hangup/>`);
    }
    if (!elevenKey) {
      console.warn("ELEVENLABS_API_KEY missing — STT will fail and TTS falls back to <Say>");
    }

    // Build conversation history + detect whether we've already greeted
    const { data: prior } = await supabase
      .from("call_events")
      .select("payload, event_type, created_at")
      .eq("session_id", sessionId)
      .in("event_type", ["ai_turn_user", "ai_turn_assistant", "ai_turn_greeted"])
      .order("created_at", { ascending: true })
      .limit(40);

    const history: Array<{ role: string; content: string }> = [];
    let hasGreeted = false;
    let emptyTurnCount = 0;
    for (const ev of prior || []) {
      const payload = ev.payload as any;
      if (ev.event_type === "ai_turn_greeted") {
        hasGreeted = true;
      } else if (ev.event_type === "ai_turn_user" && payload?.text) {
        history.push({ role: "user", content: payload.text });
      } else if (ev.event_type === "ai_turn_assistant" && payload?.text) {
        history.push({ role: "assistant", content: payload.text });
      }
    }
    // Count consecutive empty turns logged in payload (for hangup-on-silence)
    const { data: emptyEvents } = await supabase
      .from("call_events")
      .select("payload")
      .eq("session_id", sessionId)
      .eq("event_type", "ai_turn_empty")
      .order("created_at", { ascending: false })
      .limit(3);
    emptyTurnCount = (emptyEvents || []).length;

    // No recording yet (first hop or empty turn). Do not use durationInSeconds here:
    // Africa's Talking may omit call duration on partial-record callbacks even when recordingUrl exists.
    if (!recordingUrl) {
      if (!hasGreeted) {
        const greeting = aiCfg.welcome_greeting || "Hello, how can I help you today?";
        const say = await speak(greeting, voiceId, sessionId);
        await supabase.from("call_events").insert({
          session_id: sessionId,
          event_type: "ai_turn_greeted",
          payload: { text: greeting },
        });
        return xml(
          `${say}` +
          recordTag(turnUrl),
        );
      }
      // Already greeted but got an empty hop — re-prompt up to 2 times, then hang up
      if (emptyTurnCount >= 2) {
        const say = await speak("I didn't catch anything. Goodbye for now.", voiceId, sessionId);
        return xml(`${say}<Hangup/>`);
      }
      await supabase.from("call_events").insert({
        session_id: sessionId,
        event_type: "ai_turn_empty",
        payload: { reason: "no_recording" },
      });
      const say = await speak("Sorry, I didn't hear you. Please speak after the beep.", voiceId, sessionId);
      return xml(
        `${say}` +
        recordTag(turnUrl),
      );
    }

    // ---- 1. STT via ElevenLabs Scribe ----
    const transcription = await transcribeRecording(recordingUrl);
    const userText = transcription.text;
    const resolvedRecordingUrl = transcription.resolvedUrl;

    await supabase.from("call_events").insert({
      session_id: sessionId,
      event_type: "ai_turn_stt_result",
      payload: {
        text: userText,
        original_recording_url: recordingUrl,
        resolved_recording_url: resolvedRecordingUrl,
        error: transcription.error,
        duration: durationSec,
        after_hangup: !isActive,
      },
    });

    // If the recording only arrived after hangup, keep the transcript for history.
    if (!isActive) {
      if (userText) {
        await supabase.from("call_events").insert({
          session_id: sessionId,
          event_type: "ai_turn_user",
          payload: {
            text: userText,
            recording_url: resolvedRecordingUrl,
            original_recording_url: recordingUrl,
            duration: durationSec,
            after_hangup: true,
          },
        });
      }
      await supabase.from("call_events").insert({
        session_id: sessionId,
        event_type: "ai_turn_recording_after_hangup",
        payload: { recording_url: recordingUrl, resolved_recording_url: resolvedRecordingUrl, duration: durationSec },
      });
      return xml("");
    }

    if (!userText) {
      await supabase.from("call_events").insert({
        session_id: sessionId,
        event_type: "ai_turn_empty",
        payload: {
          reason: "stt_empty",
          recording_url: resolvedRecordingUrl,
          original_recording_url: recordingUrl,
          error: transcription.error,
        },
      });
      if (emptyTurnCount >= 2) {
        const say = await speak("I'm having trouble hearing you. Goodbye.", voiceId, sessionId);
        return xml(`${say}<Hangup/>`);
      }
      const say = await speak(
        "Sorry, I couldn't hear you clearly. Could you repeat that?",
        voiceId,
        sessionId,
      );
      return xml(
        `${say}` +
        recordTag(turnUrl),
      );
    }

    // ---- 2. Reasoning via Ollama Cloud ----
    const base = aiCfg.ollama_base_url.replace(/\/+$/, "");
    const ollamaHeaders: Record<string, string> = { "Content-Type": "application/json" };
    if (aiCfg.ollama_api_key) ollamaHeaders["Authorization"] = `Bearer ${aiCfg.ollama_api_key}`;

    const messages = [
      { role: "system", content: systemPrompt },
      ...history,
      { role: "user", content: userText },
    ];

    let reply = "";
    try {
      const ollamaRes = await fetch(`${base}/api/chat`, {
        method: "POST",
        headers: ollamaHeaders,
        body: JSON.stringify({
          model: aiCfg.ollama_model,
          messages,
          stream: false,
          options: { temperature: 0.7, num_predict: 200 },
        }),
      });
      if (!ollamaRes.ok) {
        const t = await ollamaRes.text().catch(() => "");
        console.error("Ollama error", ollamaRes.status, t);
        const msg = ollamaRes.status === 401 || ollamaRes.status === 403
          ? "The assistant model is not available on the current plan. Please contact support. Goodbye."
          : "The assistant is temporarily unavailable. Please try again later. Goodbye.";
        const say = await speak(msg, voiceId, sessionId);
        return xml(`${say}<Hangup/>`);
      }
      const data = await ollamaRes.json();
      reply = (data?.message?.content || "").toString().trim();
    } catch (e) {
      console.error("ollama fetch failed", e);
      const say = await speak("The assistant is unreachable. Goodbye.", voiceId, sessionId);
      return xml(`${say}<Hangup/>`);
    }

    if (!reply) reply = "I'm not sure how to help with that. Could you rephrase?";

    await supabase.from("call_events").insert([
      {
        session_id: sessionId,
        event_type: "ai_turn_user",
        payload: { text: userText, recording_url: resolvedRecordingUrl, original_recording_url: recordingUrl, duration: durationSec },
      },
      { session_id: sessionId, event_type: "ai_turn_assistant", payload: { text: reply, model: aiCfg.ollama_model } },
    ]);

    // ---- 3. TTS via ElevenLabs ----
    const replyAudio = await speak(reply, voiceId, sessionId);

    const lower = reply.toLowerCase();
    const isFarewell = FAREWELL_PHRASES.some((p) => lower.includes(p)) || lower.includes("goodbye");
    if (isFarewell) {
      return xml(`${replyAudio}<Hangup/>`);
    }

    return xml(
      `${replyAudio}` +
      recordTag(turnUrl),
    );
  } catch (err) {
    console.error("ai-voice-turn error", err);
    return xml(`<Say voice="woman">Something went wrong. Goodbye.</Say><Hangup/>`);
  }
});
