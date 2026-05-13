// Vector search over knowledge base. Called as a webhook tool from ElevenLabs agents.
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
    const body = await req.json();
    const query: string = body.query;
    if (!query || typeof query !== "string") return json({ error: "query required" }, 400);

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const terms = query.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 2).slice(0, 8);
    const { data: chunks, error } = await supabase
      .from("knowledge_chunks")
      .select("id, document_id, content")
      .limit(200);
    if (error) return json({ error: error.message }, 500);

    const matches = (chunks || [])
      .map((chunk: any) => {
        const text = String(chunk.content || "").toLowerCase();
        const score = terms.reduce((total, term) => total + (text.includes(term) ? 1 : 0), 0);
        return { ...chunk, similarity: terms.length ? score / terms.length : 0 };
      })
      .filter((chunk: any) => chunk.similarity > 0)
      .sort((a: any, b: any) => b.similarity - a.similarity)
      .slice(0, 5);

    const context = (matches || [])
      .map((m: any, i: number) => `[${i + 1}] ${m.content}`)
      .join("\n\n");

    return json({ results: matches || [], context });
  } catch (err) {
    console.error("knowledge-search error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
