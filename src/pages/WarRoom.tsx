// W.A.R. Room — wall-display of every online agent.
// Agents currently on a live call get a green/orange/red emotion ring driven
// by the AI scorer. Idle agents appear muted. 5×4 grid, paginated.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ChevronLeft, ChevronRight, RefreshCw, Swords, Loader2 } from "lucide-react";
import { toast } from "sonner";

interface AgentRow {
  agent_email: string;
  agent_name: string | null;
  status: string;
  last_call_at: string | null;
}

interface CallRow {
  id: string;
  session_id: string | null;
  agent_email: string | null;
  caller_number: string | null;
  status: string;
  started_at: string | null;
  ended_at: string | null;
  emotion: string | null;
  emotion_reason: string | null;
  emotion_updated_at: string | null;
}

const PAGE_SIZE = 20; // 5 columns × 4 rows
const SCORE_INTERVAL_MS = 12_000;
const MAX_RETRIES = 5;
const BASE_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 30_000;

const EMOTION_RING: Record<string, string> = {
  green: "ring-success-aa shadow-[0_0_24px_hsl(var(--success-aa)/0.45)]",
  orange: "ring-warning-aa shadow-[0_0_24px_hsl(var(--warning-aa)/0.45)]",
  red: "ring-destructive-aa shadow-[0_0_28px_hsl(var(--destructive-aa)/0.55)] animate-pulse",
};

// Badge backgrounds are intentionally near-white (`bg-muted`) so the AA-safe
// text colors inherit the >=4.5:1 contrast they have against the page bg.
// A colored dot inside the badge still communicates the emotion at a glance.
const EMOTION_BADGE: Record<string, string> = {
  green: "bg-muted text-success-aa border border-success-aa/40",
  orange: "bg-muted text-warning-aa border border-warning-aa/40",
  red: "bg-muted text-destructive-aa border border-destructive-aa/40",
};

function initials(name: string | null, email: string): string {
  const base = name?.trim() || email.split("@")[0];
  const parts = base.replace(/[._-]/g, " ").split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] ?? "?").toUpperCase() + (parts[1]?.[0] ?? "").toUpperCase();
}

function avatarHue(email: string): number {
  let h = 0;
  for (let i = 0; i < email.length; i++) h = (h * 31 + email.charCodeAt(i)) % 360;
  return h;
}

// AA-safe lightness for the avatar gradient: 28% L at 65% sat keeps white
// initials >= 4.5:1 contrast for every hue (worst case ~80° yellow-green).
const AVATAR_BASE_L = 28;
const AVATAR_END_L = 22;

export default function WarRoom() {
  const navigate = useNavigate();
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [calls, setCalls] = useState<CallRow[]>([]);
  const [page, setPage] = useState(0);
  const [scoring, setScoring] = useState(false);
  const [loading, setLoading] = useState(true);

  // Initial fetch
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [{ data: a }, { data: c }] = await Promise.all([
        supabase
          .from("agent_status")
          .select("agent_email, agent_name, status, last_call_at")
          .neq("status", "offline")
          .order("status", { ascending: true })
          .order("agent_name", { ascending: true }),
        supabase
          .from("call_logs")
          .select("id, session_id, agent_email, caller_number, status, started_at, ended_at, emotion, emotion_reason, emotion_updated_at")
          .is("ended_at", null),
      ]);
      if (cancelled) return;
      setAgents((a as AgentRow[]) ?? []);
      setCalls((c as CallRow[]) ?? []);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Realtime: agent_status + call_logs
  useEffect(() => {
    const ch = supabase
      .channel("war-room")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "agent_status" },
        (payload) => {
          setAgents((prev) => {
            const next = [...prev];
            const row = (payload.new ?? payload.old) as AgentRow;
            if (!row?.agent_email) return prev;
            const idx = next.findIndex((x) => x.agent_email === row.agent_email);
            if (payload.eventType === "DELETE") {
              if (idx >= 0) next.splice(idx, 1);
              return next;
            }
            if (idx >= 0) next[idx] = row;
            else next.push(row);
            return next.filter((x) => x.status !== "offline");
          });
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "call_logs" },
        (payload) => {
          setCalls((prev) => {
            const row = (payload.new ?? payload.old) as CallRow;
            if (!row?.id) return prev;
            const next = prev.filter((c) => c.id !== row.id);
            if (payload.eventType !== "DELETE" && row.ended_at == null) next.push(row);
            return next;
          });
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, []);

  const authOkRef = useRef(false);
  const retryTimerRef = useRef<number | null>(null);
  const retryCountRef = useRef(0);

  const probeAuth = useCallback(async (): Promise<boolean> => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const token = session?.access_token;
      if (!token) return false;
      const res = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/emotion-scorer/health/auth`,
        { method: "GET", headers: { Authorization: `Bearer ${token}` } },
      );
      const body = await res.json().catch(() => ({}));
      if (!body?.ok) {
        toast.error(`Auth check failed (${body?.stage ?? "unknown"}): ${body?.error ?? "unknown error"}`);
        return false;
      }
      return true;
    } catch (e) {
      console.warn("auth health probe failed", e);
      return false;
    }
  }, []);

  // Initial auth probe
  useEffect(() => {
    (async () => {
      authOkRef.current = await probeAuth();
    })();
  }, [probeAuth]);

  const clearRetry = useCallback(() => {
    if (retryTimerRef.current != null) {
      window.clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, []);

  const triggerScore = useCallback(async (isRetry = false): Promise<boolean> => {
    setScoring(true);
    let success = false;
    let failureMsg: string | null = null;
    try {
      const { data, error } = await supabase.functions.invoke("emotion-scorer", { method: "POST", body: {} });
      if (error) {
        failureMsg = `Scoring failed: ${error.message}`;
      } else if (data?.error) {
        failureMsg = `Scoring failed${data.stage ? ` (${data.stage})` : ""}: ${data.error}`;
      } else {
        success = true;
      }
    } catch (e) {
      failureMsg = e instanceof Error ? e.message : "Scoring failed";
    } finally {
      setScoring(false);
    }

    if (success) {
      retryCountRef.current = 0;
      clearRetry();
      return true;
    }

    // Only auto-retry if auth is healthy — otherwise it's a permission issue
    // and exponential retry would just spam the function.
    if (authOkRef.current && retryCountRef.current < MAX_RETRIES) {
      const attempt = retryCountRef.current + 1;
      const delay = Math.min(BASE_BACKOFF_MS * 2 ** retryCountRef.current, MAX_BACKOFF_MS);
      retryCountRef.current = attempt;
      console.warn(`emotion-scorer failed; retry ${attempt}/${MAX_RETRIES} in ${delay}ms`, failureMsg);
      clearRetry();
      retryTimerRef.current = window.setTimeout(() => {
        retryTimerRef.current = null;
        void triggerScore(true);
      }, delay);
    } else if (failureMsg && (!isRetry || retryCountRef.current >= MAX_RETRIES)) {
      // Surface the error once we've exhausted retries (or auth is bad)
      toast.error(failureMsg);
      retryCountRef.current = 0;
    }
    return false;
  }, [clearRetry]);

  // Auto-refresh emotion scores
  useEffect(() => {
    void triggerScore();
    const id = window.setInterval(() => void triggerScore(), SCORE_INTERVAL_MS);
    return () => {
      window.clearInterval(id);
      clearRetry();
    };
  }, [triggerScore, clearRetry]);

  // Map agent → live call (if any)
  const callsByAgent = useMemo(() => {
    const m = new Map<string, CallRow>();
    for (const c of calls) {
      if (c.agent_email && !c.ended_at) m.set(c.agent_email.toLowerCase(), c);
    }
    return m;
  }, [calls]);

  // Sort: live callers first (red → orange → green), then busy, then available
  const sortedAgents = useMemo(() => {
    const emotionWeight = (e: string | null | undefined) =>
      e === "red" ? 0 : e === "orange" ? 1 : e === "green" ? 2 : 3;
    return [...agents].sort((a, b) => {
      const ca = callsByAgent.get(a.agent_email.toLowerCase());
      const cb = callsByAgent.get(b.agent_email.toLowerCase());
      if (!!ca !== !!cb) return ca ? -1 : 1;
      if (ca && cb) {
        const w = emotionWeight(ca.emotion) - emotionWeight(cb.emotion);
        if (w !== 0) return w;
      }
      return (a.agent_name ?? a.agent_email).localeCompare(b.agent_name ?? b.agent_email);
    });
  }, [agents, callsByAgent]);

  const totalPages = Math.max(1, Math.ceil(sortedAgents.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const visible = sortedAgents.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  const stats = useMemo(() => {
    const live = calls.filter((c) => !c.ended_at);
    return {
      online: agents.length,
      live: live.length,
      red: live.filter((c) => c.emotion === "red").length,
      orange: live.filter((c) => c.emotion === "orange").length,
      green: live.filter((c) => c.emotion === "green").length,
    };
  }, [agents, calls]);

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Header */}
      <header className="px-8 h-16 flex items-center justify-between border-b border-border bg-card/80 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/admin")}
            className="text-muted-foreground hover:text-foreground hover:bg-muted gap-2"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </Button>
          <div className="h-6 w-px bg-border" />
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-destructive/15 flex items-center justify-center">
              <Swords className="w-4 h-4 text-destructive" />
            </div>
            <div>
              <h1 className="font-display font-bold text-base leading-none">W.A.R. Room</h1>
              <p className="text-[10px] text-muted-foreground mt-0.5">Watch · Assess · Respond</p>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-4 text-xs">
          <Stat label="Online" value={stats.online} />
          <Stat label="Live calls" value={stats.live} accent="text-primary" />
          <Stat label="Calm" value={stats.green} accent="text-success-aa" />
          <Stat label="At risk" value={stats.orange} accent="text-warning-aa" />
          <Stat label="Critical" value={stats.red} accent="text-destructive-aa" />
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => { retryCountRef.current = 0; void triggerScore(); }}
            disabled={scoring}
            className="text-muted-foreground hover:text-foreground hover:bg-muted gap-1.5"
            title="Re-run AI emotion scoring now"
          >
            {scoring ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            Re-score
          </Button>
        </div>
      </header>

      {/* Grid */}
      <main className="flex-1 p-8">
        {loading ? (
          <div className="h-full flex items-center justify-center text-muted-foreground gap-2">
            <Loader2 className="w-5 h-5 animate-spin" /> Loading the floor…
          </div>
        ) : sortedAgents.length === 0 ? (
          <div className="h-full flex items-center justify-center text-muted-foreground">
            No agents are online right now.
          </div>
        ) : (
          <div className="grid grid-cols-5 grid-rows-4 gap-4 h-[calc(100vh-10rem)]">
            {Array.from({ length: PAGE_SIZE }).map((_, i) => {
              const agent = visible[i];
              if (!agent) {
                return (
                  <div
                    key={`empty-${i}`}
                    className="rounded-2xl border border-dashed border-border-strong bg-muted/30"
                  />
                );
              }
              const call = callsByAgent.get(agent.agent_email.toLowerCase());
              const emotion = call?.emotion ?? null;
              return (
                <AgentTile
                  key={agent.agent_email}
                  agent={agent}
                  call={call ?? null}
                  emotion={emotion}
                />
              );
            })}
          </div>
        )}
      </main>

      {/* Pagination */}
      <footer className="px-8 h-14 flex items-center justify-between border-t border-border bg-card/60">
        <p className="text-xs text-muted-foreground">
          {sortedAgents.length} agent{sortedAgents.length === 1 ? "" : "s"} online · live calls highlighted
        </p>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={safePage === 0}
            className="text-muted-foreground hover:text-foreground hover:bg-muted gap-1"
          >
            <ChevronLeft className="w-4 h-4" /> Prev
          </Button>
          <span className="text-xs text-muted-foreground tabular-nums px-2">
            Page {safePage + 1} / {totalPages}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={safePage >= totalPages - 1}
            className="text-muted-foreground hover:text-foreground hover:bg-muted gap-1"
          >
            Next <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </footer>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: number; accent?: string }) {
  return (
    <div className="flex items-center gap-1.5">
      <span className={`font-display font-bold text-sm tabular-nums ${accent ?? "text-foreground"}`}>{value}</span>
      <span className="text-muted-foreground">{label}</span>
    </div>
  );
}

function AgentTile({
  agent,
  call,
  emotion,
}: {
  agent: AgentRow;
  call: CallRow | null;
  emotion: string | null;
}) {
  const isLive = !!call;
  const ringClass = isLive
    ? EMOTION_RING[emotion ?? ""] ?? "ring-primary shadow-[0_0_18px_hsl(var(--primary)/0.4)]"
    : "ring-border-strong";
  const hue = avatarHue(agent.agent_email);
  const name = agent.agent_name?.trim() || agent.agent_email.split("@")[0];

  return (
    <div
      className={`relative rounded-2xl p-4 flex flex-col items-center justify-center gap-2 border transition-all ${
        isLive ? "bg-card border-border-strong shadow-sm" : "bg-muted/40 border-border-strong"
      }`}
    >
      {/* Live tag */}
      {isLive && (
        <span
          className={`absolute top-2 right-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wide ${
            EMOTION_BADGE[emotion ?? ""] ?? "bg-primary/15 text-primary"
          }`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${
            emotion === "red" ? "bg-destructive-aa animate-pulse" : emotion === "orange" ? "bg-warning-aa" : emotion === "green" ? "bg-success-aa" : "bg-primary animate-pulse"
          }`} />
          {emotion ?? "live"}
        </span>
      )}
      {!isLive && (
        <span className="absolute top-2 right-2 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[9px] font-medium uppercase tracking-wide bg-muted text-foreground">
          {agent.status}
        </span>
      )}

      <div
        className={`w-16 h-16 rounded-full flex items-center justify-center font-bold text-lg text-white ring-2 transition-all ${ringClass}`}
        style={{
          background: `linear-gradient(135deg, hsl(${hue} 65% ${AVATAR_BASE_L}%), hsl(${(hue + 40) % 360} 70% ${AVATAR_END_L}%))`,
        }}
      >
        {initials(agent.agent_name, agent.agent_email)}
      </div>
      <p className="text-[11px] font-medium text-center leading-tight truncate max-w-full text-foreground" title={name}>
        {name}
      </p>
      {isLive ? (
        <p className="text-[10px] text-muted-foreground text-center leading-tight truncate max-w-full font-mono" title={call?.caller_number ?? ""}>
          {call?.caller_number ?? "live"}
        </p>
      ) : (
        <p className="text-[10px] text-muted-foreground text-center">idle</p>
      )}
      {isLive && emotion && call?.emotion_reason && (
        <p
          className={`text-[10px] text-center leading-tight line-clamp-2 font-medium ${
            emotion === "red" ? "text-destructive-aa" : emotion === "orange" ? "text-warning-aa" : "text-success-aa"
          }`}
          title={call.emotion_reason}
        >
          {call.emotion_reason}
        </p>
      )}
    </div>
  );
}
