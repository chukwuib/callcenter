import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface PresenceUser {
  user_id: string;
  email: string;
  name: string;
  avatar?: string;
  role: "admin" | "agent" | "approver" | null;
  online_at: string;
}

/**
 * Tracks every authenticated user currently in the app via Supabase Realtime presence.
 * - Admins use this to see who is logged in right now.
 * - Each tab joins the shared "online-users" channel and broadcasts its profile.
 */
export function useOnlinePresence(enabled = true) {
  const { user } = useAuth();
  const [online, setOnline] = useState<PresenceUser[]>([]);

  useEffect(() => {
    if (!enabled || !user) return;

    // Remove any stale channel from a previous mount (StrictMode double-invoke)
    const existing = supabase.getChannels().find((c) => c.topic === "realtime:online-users");
    if (existing) {
      supabase.removeChannel(existing);
    }

    const channel = supabase.channel("online-users", {
      config: { presence: { key: user.id } },
    });

    // CRITICAL: register presence listener BEFORE subscribe()
    channel.on("presence", { event: "sync" }, () => {
      const state = channel.presenceState<PresenceUser>();
      const flat = Object.values(state)
        .map((entries) => entries[0])
        .filter(Boolean) as PresenceUser[];
      setOnline(flat);
    });

    channel.subscribe(async (status) => {
      if (status === "SUBSCRIBED") {
        await channel.track({
          user_id: user.id,
          email: user.email,
          name: user.name,
          avatar: user.avatar,
          role: user.role,
          online_at: new Date().toISOString(),
        } satisfies PresenceUser);
      }
    });

    return () => {
      channel.untrack().then(() => supabase.removeChannel(channel));
    };
  }, [enabled, user]);

  return online;
}
