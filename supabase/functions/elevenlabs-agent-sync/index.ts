// Creates or updates an ElevenLabs Conversational AI agent from an inbound config row.
// Called by the admin UI when saving inbound AI settings.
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
    const apiKey = Deno.env.get("ELEVENLABS_API_KEY");
    if (!apiKey) return json({ error: "ELEVENLABS_API_KEY not configured" }, 500);

    const body = await req.json();
    const configId: string = body.configId;
    if (!configId) return json({ error: "configId required" }, 400);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: cfg, error } = await supabase
      .from("ai_inbound_configs")
      .select("*")
      .eq("id", configId)
      .single();

    if (error || !cfg) return json({ error: "Config not found" }, 404);

    const projectUrl = Deno.env.get("SUPABASE_URL")!;
    const memoryWebhook = `${projectUrl}/functions/v1/caller-memory-webhook`;
    const knowledgeWebhook = `${projectUrl}/functions/v1/knowledge-search`;

    const agentPayload = {
      name: cfg.name,
      conversation_config: {
        agent: {
          first_message: cfg.welcome_greeting,
          language: cfg.default_language,
          prompt: {
            prompt: `${cfg.system_prompt}\n\nSupported languages: ${(cfg.supported_languages || []).join(", ")}.`,
            llm: cfg.llm_model.startsWith("openai/") ? "gpt-5" : "gemini-2.5-flash",
            tools: [
              {
                type: "webhook",
                name: "lookup_caller_history",
                description: "Look up the caller's previous conversation history and notes by phone number.",
                api_schema: {
                  url: memoryWebhook,
                  method: "POST",
                  request_body_schema: {
                    type: "object",
                    properties: {
                      phone_number: {
                        type: "string",
                        description: "The caller's phone number in E.164 format (e.g. +2348012345678).",
                      },
                    },
                    required: ["phone_number"],
                  },
                },
              },
              {
                type: "webhook",
                name: "search_knowledge_base",
                description: "Search the knowledge base for information to answer the caller's question.",
                api_schema: {
                  url: knowledgeWebhook,
                  method: "POST",
                  request_body_schema: {
                    type: "object",
                    properties: {
                      query: {
                        type: "string",
                        description: "The search query or question to look up in the knowledge base.",
                      },
                    },
                    required: ["query"],
                  },
                },
              },
            ],
          },
        },
        tts: cfg.voice_id ? { voice_id: cfg.voice_id } : undefined,
      },
      platform_settings: {
        call_limits: {
          max_duration_seconds: cfg.max_call_duration_seconds,
        },
      },
    };

    let agentId = cfg.elevenlabs_agent_id;
    let elRes: Response;

    if (agentId) {
      // update
      elRes = await fetch(`https://api.elevenlabs.io/v1/convai/agents/${agentId}`, {
        method: "PATCH",
        headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(agentPayload),
      });
    } else {
      // create
      elRes = await fetch("https://api.elevenlabs.io/v1/convai/agents/create", {
        method: "POST",
        headers: { "xi-api-key": apiKey, "Content-Type": "application/json" },
        body: JSON.stringify(agentPayload),
      });
    }

    const elData = await elRes.json().catch(() => ({}));
    if (!elRes.ok) {
      console.error("ElevenLabs error", elRes.status, elData);
      return json({ error: "ElevenLabs API error", status: elRes.status, details: elData }, 502);
    }

    if (!agentId) agentId = elData.agent_id;

    await supabase
      .from("ai_inbound_configs")
      .update({ elevenlabs_agent_id: agentId })
      .eq("id", configId);

    return json({ success: true, agent_id: agentId });
  } catch (err) {
    console.error("elevenlabs-agent-sync error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
