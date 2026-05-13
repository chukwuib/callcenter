import { useState } from "react";
import { useOnlinePresence } from "@/hooks/useOnlinePresence";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Shield, HeadphonesIcon, Users, MonitorPlay } from "lucide-react";
import ScreenViewDialog from "@/components/admin/ScreenViewDialog";

const initials = (name: string) =>
  name
    .split(" ")
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export default function OnlineUsersPanel() {
  const online = useOnlinePresence(true);
  const [viewing, setViewing] = useState<{ email: string; name: string } | null>(null);

  return (
    <div className="stat-card">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Users className="w-4 h-4 text-primary" />
          <h4 className="font-display font-semibold">Online Users</h4>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-success/10 text-success text-xs font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
            {online.length} live
          </span>
        </div>
      </div>

      {online.length === 0 ? (
        <p className="text-xs text-muted-foreground text-center py-6">
          No active sessions right now.
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {online.map((u) => (
            <div
              key={u.user_id}
              className="relative flex flex-col items-center text-center p-3 rounded-xl bg-muted/40 hover:bg-muted/60 transition-colors"
            >
              <div className="relative">
                <Avatar className="w-12 h-12 ring-2 ring-background">
                  <AvatarImage src={u.avatar} alt={u.name} />
                  <AvatarFallback className="bg-primary/10 text-primary text-sm font-bold">
                    {initials(u.name || u.email)}
                  </AvatarFallback>
                </Avatar>
                <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full bg-success ring-2 ring-background" />
              </div>
              <p className="mt-2 text-xs font-medium truncate w-full">{u.name}</p>
              <p className="text-[10px] text-muted-foreground truncate w-full">{u.email}</p>
              <span
                className={`mt-1.5 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-medium ${
                  u.role === "admin"
                    ? "bg-primary/10 text-primary"
                    : u.role === "agent"
                    ? "bg-info/10 text-info"
                    : "bg-warning/10 text-warning"
                }`}
              >
                {u.role === "admin" ? (
                  <Shield className="w-2.5 h-2.5" />
                ) : u.role === "agent" ? (
                  <HeadphonesIcon className="w-2.5 h-2.5" />
                ) : null}
                {u.role ? u.role.charAt(0).toUpperCase() + u.role.slice(1) : "Pending"}
              </span>

              {u.role === "agent" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setViewing({ email: u.email, name: u.name })}
                  className="mt-2 h-7 w-full gap-1 text-[10px]"
                >
                  <MonitorPlay className="w-3 h-3" /> View screen
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      <ScreenViewDialog
        agentEmail={viewing?.email ?? null}
        agentName={viewing?.name}
        onClose={() => setViewing(null)}
      />
    </div>
  );
}
