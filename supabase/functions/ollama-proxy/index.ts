// Ollama proxy: lists models and proxies chat completions.
// Reads base URL + API key from public.ai_inbound_configs (active row) by default,
// or from request body for "test connection" use cases.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

async function loadActiveConfig() {
  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );
  const { data } = await supabase
    .from("ai_inbound_configs")
    .select("ollama_base_url, ollama_api_key, ollama_model")
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ?? null;
}

function normalizeBase(url: string) {
  return url.replace(/\/+$/, "");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const body = await req.json().catch(() => ({}));
    const action = body?.action as string | undefined;

    let baseUrl: string | undefined = body?.base_url;
    let apiKey: string | undefined = body?.api_key;

    if (!baseUrl) {
      const cfg = await loadActiveConfig();
      baseUrl = cfg?.ollama_base_url ?? undefined;
      apiKey = apiKey ?? cfg?.ollama_api_key ?? undefined;
    }

    if (!baseUrl) return json({ error: "Ollama base URL is not configured" }, 400);
    const base = normalizeBase(baseUrl);

    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (apiKey) headers["Authorization"] = `Bearer ${apiKey}`;

    if (action === "list_models") {
      const r = await fetch(`${base}/api/tags`, { headers });
      const text = await r.text();
      if (!r.ok) return json({ error: `Ollama ${r.status}: ${text}` }, r.status);
      const data = JSON.parse(text);
      const models = (data?.models ?? []).map((m: any) => ({
        name: m.name ?? m.model,
        size: m.size,
        parameter_size: m.details?.parameter_size,
        family: m.details?.family,
        modified_at: m.modified_at,
      }));
      return json({ models });
    }

    if (action === "chat") {
      const model = body?.model;
      const messages = body?.messages;
      if (!model || !Array.isArray(messages)) {
        return json({ error: "model and messages[] are required" }, 400);
      }
      const r = await fetch(`${base}/api/chat`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          model,
          messages,
          stream: false,
          options: body?.options ?? { temperature: 0.7 },
        }),
      });
      const text = await r.text();
      if (!r.ok) return json({ error: `Ollama ${r.status}: ${text}` }, r.status);
      const data = JSON.parse(text);
      return json({ reply: data?.message?.content ?? "", raw: data });
    }

    return json({ error: "Unknown action. Use 'list_models' or 'chat'." }, 400);
  } catch (e) {
    console.error("ollama-proxy error", e);
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
