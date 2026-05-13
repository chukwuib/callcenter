import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Search, RefreshCw, Shield, HeadphonesIcon, MoreHorizontal, UserX, CheckCircle2, Clock, Tag } from "lucide-react";
import AgentSkillsDialog from "./AgentSkillsDialog";

interface AdminUser {
  id: string;
  email: string;
  display_name: string | null;
  avatar_url: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed: boolean;
  roles: string[];
}

const formatDate = (iso: string | null) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};

export default function UserManagementView() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminUser | null>(null);
  const [skillsFor, setSkillsFor] = useState<AdminUser | null>(null);
  const { user: currentUser } = useAuth();
  const isApprover = currentUser?.role === "approver";

  const fetchUsers = async () => {
    setLoading(true);
    const { data, error } = await supabase.functions.invoke("admin-users", { method: "GET" });
    if (error) {
      toast.error(error.message || "Failed to load users");
    } else {
      setUsers(data?.users || []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const callAction = async (
    user: AdminUser,
    action: "assign" | "revoke" | "delete",
    role?: "admin" | "agent",
  ) => {
    setBusyId(user.id);
    const { data, error } = await supabase.functions.invoke("admin-users", {
      method: "POST",
      body: { action, userId: user.id, role },
    });
    setBusyId(null);
    if (error || data?.error) {
      toast.error(error?.message || data?.error || "Action failed");
      return;
    }
    toast.success(
      action === "delete"
        ? "User deleted"
        : action === "assign"
        ? `${role} role granted`
        : `${role} role revoked`,
    );
    fetchUsers();
  };

  const filtered = users.filter((u) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email?.toLowerCase().includes(q) ||
      u.display_name?.toLowerCase().includes(q)
    );
  });

  const pendingCount = users.filter((u) => u.roles.length === 0).length;
  const adminCount = users.filter((u) => u.roles.includes("admin")).length;
  const agentCount = users.filter((u) => u.roles.includes("agent")).length;

  return (
    <div className="space-y-6">
      {/* Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <SummaryCard label="Total Users" value={users.length} icon={<Shield className="w-5 h-5 text-muted-foreground" />} />
        <SummaryCard label="Admins" value={adminCount} icon={<Shield className="w-5 h-5 text-primary" />} accent="text-primary" />
        <SummaryCard label="Agents" value={agentCount} icon={<HeadphonesIcon className="w-5 h-5 text-info" />} accent="text-info" />
        <SummaryCard label="Pending Approval" value={pendingCount} icon={<Clock className="w-5 h-5 text-warning" />} accent="text-warning" />
      </div>

      {/* Toolbar */}
      <div className="flex items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="pl-9 h-9 text-sm"
          />
        </div>
        <Button variant="outline" size="sm" onClick={fetchUsers} disabled={loading} className="gap-2">
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      {/* Table */}
      <div className="stat-card overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50">
              <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Roles</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-4 py-3 font-medium">Last sign-in</th>
                <th className="px-4 py-3 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                    Loading users…
                  </td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">
                    No users found.
                  </td>
                </tr>
              )}
              {!loading &&
                filtered.map((u) => {
                  const isAdmin = u.roles.includes("admin");
                  const isAgent = u.roles.includes("agent");
                  const isPending = u.roles.length === 0;
                  return (
                    <tr key={u.id} className="border-t border-border hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                            {(u.display_name || u.email || "?").charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="font-medium truncate">{u.display_name || "Unnamed"}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {isAdmin && <RoleBadge label="Admin" tone="primary" />}
                          {isAgent && <RoleBadge label="Agent" tone="info" />}
                          {isPending && <RoleBadge label="Pending" tone="warning" />}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="truncate max-w-[200px]">{u.email}</span>
                          {u.email_confirmed && <CheckCircle2 className="w-3.5 h-3.5 text-success shrink-0" />}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDate(u.created_at)}</td>
                      <td className="px-4 py-3 text-muted-foreground">{formatDate(u.last_sign_in_at)}</td>
                      <td className="px-4 py-3 text-right">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="sm" disabled={busyId === u.id}>
                              <MoreHorizontal className="w-4 h-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="w-48 bg-popover">
                            <DropdownMenuLabel>Manage roles</DropdownMenuLabel>
                            {!isAgent && (
                              <DropdownMenuItem onClick={() => callAction(u, "assign", "agent")}>
                                <HeadphonesIcon className="w-4 h-4 mr-2" /> Grant Agent
                              </DropdownMenuItem>
                            )}
                            {!isApprover && isAgent && (
                              <DropdownMenuItem onClick={() => callAction(u, "revoke", "agent")}>
                                <UserX className="w-4 h-4 mr-2" /> Revoke Agent
                              </DropdownMenuItem>
                            )}
                            {!isApprover && !isAdmin && (
                              <DropdownMenuItem onClick={() => callAction(u, "assign", "admin")}>
                                <Shield className="w-4 h-4 mr-2" /> Grant Admin
                              </DropdownMenuItem>
                            )}
                            {!isApprover && isAdmin && (
                              <DropdownMenuItem onClick={() => callAction(u, "revoke", "admin")}>
                                <UserX className="w-4 h-4 mr-2" /> Revoke Admin
                              </DropdownMenuItem>
                            )}
                            {!isApprover && isAgent && (
                              <DropdownMenuItem onClick={() => setSkillsFor(u)}>
                                <Tag className="w-4 h-4 mr-2" /> Manage skills
                              </DropdownMenuItem>
                            )}
                            {!isApprover && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => setConfirmDelete(u)}
                                >
                                  <UserX className="w-4 h-4 mr-2" /> Delete user
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      </div>

      <AlertDialog open={!!confirmDelete} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this user?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove {confirmDelete?.email} from the platform. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (confirmDelete) callAction(confirmDelete, "delete");
                setConfirmDelete(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {skillsFor && (
        <AgentSkillsDialog
          open={!!skillsFor}
          onClose={() => setSkillsFor(null)}
          agentEmail={skillsFor.email}
          agentName={skillsFor.display_name}
        />
      )}
    </div>
  );
}

function SummaryCard({ label, value, icon, accent }: { label: string; value: number; icon: React.ReactNode; accent?: string }) {
  return (
    <div className="stat-card flex items-start justify-between">
      <div>
        <p className="text-xs text-muted-foreground mb-1">{label}</p>
        <p className={`text-2xl font-display font-bold ${accent ?? ""}`}>{value}</p>
      </div>
      <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">{icon}</div>
    </div>
  );
}

function RoleBadge({ label, tone }: { label: string; tone: "primary" | "info" | "warning" }) {
  const toneClass =
    tone === "primary"
      ? "bg-primary/10 text-primary"
      : tone === "info"
      ? "bg-info/10 text-info"
      : "bg-warning/10 text-warning";
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${toneClass}`}>
      {label}
    </span>
  );
}
