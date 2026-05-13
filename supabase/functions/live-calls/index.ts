// Returns recent call_logs for the Admin live feed.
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
  if (req.method !== "GET") return json({ error: "Method not allowed" }, 405);

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const url = new URL(req.url);
    const limit = Math.min(parseInt(url.searchParams.get("limit") || "25", 10), 100);

    const [{ data: calls }, { data: agents }, { count: activeCount }] = await Promise.all([
      supabase.from("call_logs").select("*").order("started_at", { ascending: false }).limit(limit),
      supabase.from("agent_status").select("*").order("agent_email"),
      supabase.from("call_logs").select("*", { count: "exact", head: true }).is("ended_at", null),
    ]);

    return json({
      calls: calls || [],
      agents: agents || [],
      activeCalls: activeCount || 0,
    });
  } catch (err) {
    console.error("live-calls error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
