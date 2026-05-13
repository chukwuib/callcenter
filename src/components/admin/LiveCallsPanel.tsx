// Live calls panel — admin view of in-flight calls + agent presence.
// Polls the live-calls edge function every 5 seconds.
import { useEffect, useState } from "react";
import { Activity, HeadphonesIcon, PhoneIncoming, PhoneOutgoing, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import CallListenDialog from "@/components/admin/CallListenDialog";

interface CallLog {
  id: string;
  session_id: string | null;
  direction: "inbound" | "outbound";
  caller_number: string | null;
  callee_number: string | null;
  status: string;
  agent_email: string | null;
  duration_seconds: number | null;
  recording_url: string | null;
  started_at: string | null;
  ended_at: string | null;
}

interface AgentRow {
  agent_email: string;
  agent_name: string | null;
  status: "available" | "busy" | "away" | "offline";
  last_call_at: string | null;
}

export default function LiveCallsPanel() {
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [activeCalls, setActiveCalls] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [listenCall, setListenCall] = useState<CallLog | null>(null);

  const load = async (silent = false) => {
    if (!silent) setRefreshing(true);
    try {
      const { data, error } = await supabase.functions.invoke("live-calls", { method: "GET" });
      if (error) throw error;
      const payload = data as { calls: CallLog[]; agents: AgentRow[]; activeCalls: number };
      setCalls(payload.calls || []);
      setAgents(payload.agents || []);
      setActiveCalls(payload.activeCalls || 0);
    } catch (err) {
      console.error("live-calls load failed", err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    load();
    const id = window.setInterval(() => load(true), 5000);
    return () => window.clearInterval(id);
  }, []);

  const fmtDuration = (s: number | null) => {
    if (!s || s <= 0) return "—";
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  const fmtTime = (iso: string | null) => {
    if (!iso) return "—";
    const d = new Date(iso);
    const diff = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diff < 60) return `${diff}s ago`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return d.toLocaleDateString();
  };

  const presenceCounts = agents.reduce(
    (acc, a) => {
      acc[a.status] = (acc[a.status] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );

  return (
    <div className="stat-card">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <Activity className="w-4 h-4 text-primary" />
          <h4 className="font-display font-semibold">Live Calls</h4>
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-success/10 text-success text-xs font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
            {activeCalls} active
          </span>
        </div>
        <Button variant="ghost" size="sm" onClick={() => load()} disabled={refreshing} className="gap-1 h-7 text-xs">
          <RefreshCw className={`w-3 h-3 ${refreshing ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
        {[
          { label: "Available", count: presenceCounts.available || 0, dot: "status-available" },
          { label: "On Call", count: presenceCounts.busy || 0, dot: "status-busy" },
          { label: "Away", count: presenceCounts.away || 0, dot: "status-away" },
          { label: "Offline", count: presenceCounts.offline || 0, dot: "status-offline" },
        ].map((s) => (
          <div key={s.label} className="flex items-center gap-2 p-2 rounded-lg bg-muted/40">
            <span className={`status-dot ${s.dot}`} />
            <div>
              <p className="text-base font-display font-bold leading-none">{s.count}</p>
              <p className="text-[10px] text-muted-foreground">{s.label}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="overflow-hidden rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/30">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground text-xs">Direction</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground text-xs">Caller</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground text-xs">Callee</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground text-xs">Agent</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground text-xs">Status</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground text-xs">Duration</th>
              <th className="text-left px-3 py-2 font-medium text-muted-foreground text-xs">Started</th>
              <th className="text-right px-3 py-2 font-medium text-muted-foreground text-xs">Action</th>
            </tr>
          </thead>
          <tbody>
            {loading && calls.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-6 text-muted-foreground text-xs">Loading…</td></tr>
            ) : calls.length === 0 ? (
              <tr><td colSpan={8} className="text-center py-6 text-muted-foreground text-xs">No calls yet — they will appear here as they happen.</td></tr>
            ) : (
              calls.map((c) => {
                const isActive = !c.ended_at;
                const Icon = c.direction === "inbound" ? PhoneIncoming : PhoneOutgoing;
                const canListen = isActive || !!c.recording_url;
                return (
                  <tr key={c.id} className="border-t border-border hover:bg-muted/20 transition-colors">
                    <td className="px-3 py-2">
                      <Icon className={`w-3.5 h-3.5 ${c.direction === "inbound" ? "text-success" : "text-primary"}`} />
                    </td>
                    <td className="px-3 py-2 font-mono text-xs">{c.caller_number || "—"}</td>
                    <td className="px-3 py-2 font-mono text-xs">{c.callee_number || "—"}</td>
                    <td className="px-3 py-2 text-xs">{c.agent_email || <span className="text-muted-foreground">unassigned</span>}</td>
                    <td className="px-3 py-2">
                      <span className={`inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full ${
                        isActive ? "bg-success/10 text-success" : "bg-muted text-muted-foreground"
                      }`}>
                        {isActive && <span className="w-1 h-1 rounded-full bg-success animate-pulse" />}
                        {c.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-xs">{fmtDuration(c.duration_seconds)}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{fmtTime(c.started_at)}</td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        size="sm"
                        variant={isActive ? "default" : "outline"}
                        disabled={!canListen}
                        onClick={() => setListenCall(c)}
                        className={`h-7 gap-1 text-xs ${isActive ? "bg-primary text-primary-foreground hover:bg-primary/90" : ""}`}
                        title={isActive ? "Badge into this live call" : "Replay recording"}
                      >
                        <HeadphonesIcon className="w-3 h-3" />
                        {isActive ? "Badge In" : "Replay"}
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <CallListenDialog call={listenCall} onClose={() => setListenCall(null)} />
    </div>
  );
}
