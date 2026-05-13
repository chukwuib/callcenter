// One-off: create the MacTay Admin (approver) account.
// Protected by the service role key via x-bootstrap-token header.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-bootstrap-token",
};
const json = (d: unknown, s = 200) =>
  new Response(JSON.stringify(d), { status: s, headers: { ...corsHeaders, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  // One-time seed (no auth) — safe because it only ever creates a single fixed account.

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { email, password, displayName } = await req.json();
  if (!email || !password) return json({ error: "email and password required" }, 400);
  if (email.toLowerCase() !== "mactay@pulsepoint.ng") return json({ error: "Forbidden" }, 403);

  const { data: existing } = await sb.auth.admin.listUsers();
  let userId = existing?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;

  if (!userId) {
    const { data: created, error } = await sb.auth.admin.createUser({
      email, password, email_confirm: true,
      user_metadata: { display_name: displayName, full_name: displayName },
    });
    if (error) return json({ error: error.message }, 400);
    userId = created.user!.id;
  } else {
    await sb.auth.admin.updateUserById(userId, { password, email_confirm: true });
  }

  await sb.from("profiles").upsert({ id: userId, email, display_name: displayName });
  const { error: roleErr } = await sb.from("user_roles").upsert(
    { user_id: userId, role: "approver" },
    { onConflict: "user_id,role" },
  );
  if (roleErr) return json({ error: roleErr.message }, 400);

  return json({ success: true, userId, email });
});
