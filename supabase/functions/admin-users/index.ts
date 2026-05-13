// Admin-only: list users with profiles + roles, assign or revoke roles.
// Validates the caller's JWT and confirms they have the 'admin' role.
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

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) return json({ error: "Unauthorized" }, 401);
    const jwt = authHeader.replace("Bearer ", "");

    const url = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Verify the caller
    const userClient = createClient(url, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser(jwt);
    if (userErr || !userData?.user) return json({ error: "Unauthorized" }, 401);
    const callerId = userData.user.id;

    // Service-role client for admin ops
    const sb = createClient(url, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // Confirm caller is admin OR approver
    const [{ data: isAdmin }, { data: isApprover }] = await Promise.all([
      sb.rpc("has_role", { _user_id: callerId, _role: "admin" }),
      sb.rpc("has_role", { _user_id: callerId, _role: "approver" }),
    ]);
    if (!isAdmin && !isApprover) return json({ error: "Forbidden" }, 403);

    if (req.method === "GET") {
      const { data: usersList, error: listErr } = await sb.auth.admin.listUsers({ perPage: 200 });
      if (listErr) return json({ error: listErr.message }, 500);

      const ids = usersList.users.map((u) => u.id);
      const [{ data: profiles }, { data: roles }] = await Promise.all([
        sb.from("profiles").select("id, display_name, avatar_url").in("id", ids),
        sb.from("user_roles").select("user_id, role").in("user_id", ids),
      ]);

      const profileMap = new Map((profiles || []).map((p) => [p.id, p]));
      const roleMap = new Map<string, string[]>();
      (roles || []).forEach((r) => {
        const arr = roleMap.get(r.user_id) || [];
        arr.push(r.role);
        roleMap.set(r.user_id, arr);
      });

      const result = usersList.users.map((u) => ({
        id: u.id,
        email: u.email,
        created_at: u.created_at,
        last_sign_in_at: u.last_sign_in_at,
        email_confirmed: !!u.email_confirmed_at,
        display_name: profileMap.get(u.id)?.display_name ?? null,
        avatar_url: profileMap.get(u.id)?.avatar_url ?? null,
        roles: roleMap.get(u.id) || [],
      }));

      return json({ users: result });
    }

    if (req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      const { action, userId, role } = body as { action: string; userId: string; role?: "admin" | "agent" };

      if (!userId) return json({ error: "userId required" }, 400);

      // Approvers (non-admins) can ONLY assign the agent role.
      if (!isAdmin && isApprover) {
        if (action !== "assign" || role !== "agent") {
          return json({ error: "Approvers can only grant the Agent role" }, 403);
        }
      }

      if (action === "assign") {
        if (role !== "admin" && role !== "agent") return json({ error: "Invalid role" }, 400);
        const { error } = await sb
          .from("user_roles")
          .upsert({ user_id: userId, role }, { onConflict: "user_id,role" });
        if (error) return json({ error: error.message }, 400);
        return json({ success: true });
      }

      if (action === "revoke") {
        if (role !== "admin" && role !== "agent") return json({ error: "Invalid role" }, 400);
        if (role === "admin") {
          const { count } = await sb
            .from("user_roles")
            .select("*", { count: "exact", head: true })
            .eq("role", "admin");
          if ((count ?? 0) <= 1) return json({ error: "Cannot remove the last admin" }, 400);
        }
        const { error } = await sb
          .from("user_roles")
          .delete()
          .eq("user_id", userId)
          .eq("role", role);
        if (error) return json({ error: error.message }, 400);
        return json({ success: true });
      }

      if (action === "delete") {
        if (userId === callerId) return json({ error: "You cannot delete your own account" }, 400);
        const { error } = await sb.auth.admin.deleteUser(userId);
        if (error) return json({ error: error.message }, 400);
        return json({ success: true });
      }

      return json({ error: "Unknown action" }, 400);
    }

    return json({ error: "Method not allowed" }, 405);
  } catch (err) {
    console.error("admin-users error", err);
    return json({ error: err instanceof Error ? err.message : "Unknown error" }, 500);
  }
});
