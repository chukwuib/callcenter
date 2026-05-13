// Manage agent presence: GET to read all agents, POST to update self.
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

const ALLOWED = ["available", "busy", "away", "offline"];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  try {
    if (req.method === "GET") {
      const { data, error } = await supabase
        .from("agent_status")
        .select("*")
        .order("agent_email", { ascending: true });
      if (error) throw error;
      return json({ agents: data || [] });
    }

    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const { agentEmail, agentName, status } = body as {
        agentEmail?: string; agentName?: string; status?: string;
      };

      if (!agentEmail || typeof agentEmail !== "string") {
        return json({ error: "agentEmail is required" }, 400);
      }
      if (!status || !ALLOWED.includes(status)) {
        return json({ error: `status must be one of: ${ALLOWED.join(", ")}` }, 400);
      }

      const { data, error } = await supabase
        .from("agent_status")
        .upsert({
          agent_email: agentEmail,
          agent_name: agentName || null,
          status,
        }, { onConflict: "agent_email" })
        .select()
        .single();

      if (error) throw error;
      return json({ agent: data });
    }

    return json({ error: "Method not allowed" }, 405);
  } catch (err) {
    console.error("agent-status error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
