// One-time bootstrap: creates the initial super admin.
// Requires header `x-bootstrap-token` matching SUPABASE_SERVICE_ROLE_KEY (only the platform owner has it).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-bootstrap-token",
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
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Allow this endpoint ONLY while no admin role exists yet (one-time bootstrap),
    // OR if the caller provides the service role key as bootstrap token.
    const token = req.headers.get("x-bootstrap-token");
    const { count: adminCount } = await sb
      .from("user_roles")
      .select("*", { count: "exact", head: true })
      .eq("role", "admin");

    if ((adminCount ?? 0) > 0 && token !== serviceKey) {
      return json({ error: "Bootstrap already completed" }, 403);
    }

    const { email, password, displayName } = await req.json();
    if (!email || !password) return json({ error: "email and password required" }, 400);

    // Try to find existing user
    const { data: existing } = await sb.auth.admin.listUsers();
    let userId = existing?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id;

    if (!userId) {
      const { data: created, error: createErr } = await sb.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName || "Super Admin", full_name: displayName || "Super Admin" },
      });
      if (createErr) return json({ error: createErr.message }, 400);
      userId = created.user!.id;
    } else {
      // Reset password + confirm
      await sb.auth.admin.updateUserById(userId, { password, email_confirm: true });
    }

    // Ensure profile
    await sb.from("profiles").upsert({
      id: userId,
      email,
      display_name: displayName || "Super Admin",
    });

    // Assign admin role
    const { error: roleErr } = await sb.from("user_roles").upsert(
      { user_id: userId, role: "admin" },
      { onConflict: "user_id,role" },
    );
    if (roleErr) return json({ error: roleErr.message }, 400);

    return json({ success: true, userId, email });
  } catch (err) {
    console.error("bootstrap-admin error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
