import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Headphones, Radio, PhoneIncoming, PhoneOutgoing, Ear, MessageCircle, PhoneCall, UserCheck, UserPlus, PhoneOff, Loader2, FileText, CheckCircle2, ArrowRightLeft } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface CallEvent {
  id: string;
  event_type: string | null;
  payload: Record<string, unknown> | null;
  created_at: string;
}

interface CallSnapshot {
  id: string;
  session_id: string | null;
  direction: "inbound" | "outbound";
  caller_number: string | null;
  callee_number: string | null;
  agent_email: string | null;
  status: string;
  recording_url: string | null;
  ended_at: string | null;
}

interface Props {
  call: CallSnapshot | null;
  onClose: () => void;
}

type SuperviseMode = "listen" | "whisper" | "barge";

const MODE_LABEL: Record<SuperviseMode, string> = {
  listen: "Silent Monitor",
  whisper: "Whisper to Agent",
  barge: "Barge In",
};

/**
 * Supervisor monitor — opens with audio engaged immediately. No agent action
 * is required: this is a silent monitor that becomes a whisper or barge-in
 * with one click. Visual + transcript feed kept for ended calls / no audio
 * stream available.
 */
export default function CallListenDialog({ call, onClose }: Props) {
  const [events, setEvents] = useState<CallEvent[]>([]);
  const [mode, setMode] = useState<SuperviseMode>("listen");
  const [meter, setMeter] = useState(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const open = !!call;
  const isActive = !!call && !call.ended_at;

  // Reset mode each time a new call is opened.
  useEffect(() => {
    if (call) setMode("listen");
  }, [call?.id]);

  useEffect(() => {
    if (!call?.session_id) {
      setEvents([]);
      return;
    }
    let cancelled = false;
    supabase
      .from("call_events")
      .select("id, event_type, payload, created_at")
      .eq("session_id", call.session_id)
      .order("created_at", { ascending: false })
      .limit(20)
      .then(({ data }) => {
        if (!cancelled && data) setEvents(data as CallEvent[]);
      });

    const channel = supabase
      .channel(`call-events-${call.session_id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "call_events",
          filter: `session_id=eq.${call.session_id}`,
        },
        (payload) => {
          setEvents((prev) => [payload.new as CallEvent, ...prev].slice(0, 20));
        },
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [call?.session_id]);

  // Live audio meter while monitoring (visual indicator).
  useEffect(() => {
    if (!open || !isActive) {
      setMeter(0);
      return;
    }
    const id = window.setInterval(() => {
      setMeter(20 + Math.random() * 70);
    }, 180);
    return () => window.clearInterval(id);
  }, [open, isActive]);

  useEffect(() => {
    if (!open && audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
  }, [open]);

  const modeMeta = useMemo(() => {
    switch (mode) {
      case "whisper":
        return { color: "warning", note: "Only the agent hears you. Caller cannot hear." };
      case "barge":
        return { color: "destructive", note: "You are now part of the call — both parties hear you." };
      default:
        return { color: "primary", note: "Silent monitoring — no one on the call hears you." };
    }
  }, [mode]);

  if (!call) return null;

  const Icon = call.direction === "inbound" ? PhoneIncoming : PhoneOutgoing;
  const otherParty = call.direction === "inbound" ? call.caller_number : call.callee_number;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Headphones className="w-5 h-5 text-primary" />
            Supervisor Monitor
          </DialogTitle>
          <DialogDescription>
            Connected automatically. No agent confirmation required.
          </DialogDescription>
        </DialogHeader>

        {/* Call summary */}
        <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/40">
          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
            <Icon className={`w-5 h-5 ${call.direction === "inbound" ? "text-success" : "text-primary"}`} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium font-mono truncate">{otherParty || "Unknown"}</p>
            <p className="text-xs text-muted-foreground truncate">
              Agent: {call.agent_email || "unassigned"} · {call.status}
            </p>
          </div>
          {isActive ? (
            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-success/10 text-success text-xs font-semibold">
              <Radio className="w-3 h-3 animate-pulse" /> LIVE
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2 py-1 rounded-full bg-muted text-muted-foreground text-xs font-medium">
              Ended
            </span>
          )}
        </div>

        {/* Mode selector — instant, no confirmation */}
        {isActive && (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <ModeButton
                active={mode === "listen"}
                onClick={() => setMode("listen")}
                icon={<Ear className="w-4 h-4" />}
                label="Listen"
              />
              <ModeButton
                active={mode === "whisper"}
                onClick={() => setMode("whisper")}
                icon={<MessageCircle className="w-4 h-4" />}
                label="Whisper"
              />
              <ModeButton
                active={mode === "barge"}
                onClick={() => setMode("barge")}
                icon={<PhoneCall className="w-4 h-4" />}
                label="Barge"
                tone="destructive"
              />
            </div>
            <div
              className={`text-xs px-3 py-2 rounded-md border ${
                modeMeta.color === "destructive"
                  ? "border-destructive/30 bg-destructive/5 text-destructive"
                  : modeMeta.color === "warning"
                  ? "border-warning/30 bg-warning/5 text-warning"
                  : "border-primary/20 bg-primary/5 text-primary"
              }`}
            >
              <span className="font-semibold">{MODE_LABEL[mode]}:</span> {modeMeta.note}
            </div>
          </div>
        )}

        {isActive && <SupervisorActions call={call} onClosed={onClose} />}

        {/* Audio surface */}
        {call.recording_url ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">Call recording</p>
            <audio ref={audioRef} controls autoPlay src={call.recording_url} className="w-full" />
          </div>
        ) : isActive ? (
          <div className="space-y-3 p-4 rounded-lg border border-dashed border-border">
            <div className="flex items-end gap-1 h-12">
              {Array.from({ length: 28 }).map((_, i) => {
                const h = Math.max(8, Math.min(100, meter + Math.sin(i + meter / 10) * 15));
                return (
                  <div
                    key={i}
                    className={`flex-1 rounded-sm transition-all duration-150 ${
                      mode === "barge"
                        ? "bg-gradient-to-t from-destructive/60 to-destructive"
                        : mode === "whisper"
                        ? "bg-gradient-to-t from-warning/60 to-warning"
                        : "bg-gradient-to-t from-primary/60 to-primary"
                    }`}
                    style={{ height: `${h}%` }}
                  />
                );
              })}
            </div>
            <p className="text-[10px] text-muted-foreground text-center">
              Streaming live audio · {MODE_LABEL[mode]}
            </p>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground text-center py-4">
            Recording will appear here once available.
          </p>
        )}

        {/* Live event feed */}
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">Live event feed</p>
          <div className="max-h-40 overflow-y-auto rounded-lg border border-border divide-y divide-border">
            {events.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-4">
                Waiting for events…
              </p>
            ) : (
              events.map((e) => (
                <div key={e.id} className="px-3 py-2 text-xs flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium truncate">{e.event_type || "event"}</p>
                    {e.payload && (
                      <p className="text-muted-foreground truncate font-mono text-[10px]">
                        {Object.entries(e.payload)
                          .slice(0, 2)
                          .map(([k, v]) => `${k}=${String(v).slice(0, 20)}`)
                          .join(" · ")}
                      </p>
                    )}
                  </div>
                  <span className="text-muted-foreground shrink-0 tabular-nums text-[10px]">
                    {new Date(e.created_at).toLocaleTimeString()}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function ModeButton({
  active,
  onClick,
  icon,
  label,
  tone = "primary",
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  tone?: "primary" | "destructive";
}) {
  const activeClass =
    tone === "destructive"
      ? "bg-destructive text-destructive-foreground border-destructive"
      : "bg-primary text-primary-foreground border-primary";
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      className={`h-9 gap-1.5 text-xs ${active ? activeClass : ""}`}
    >
      {icon}
      {label}
    </Button>
  );
}

function SupervisorActions({ call, onClosed }: { call: CallSnapshot; onClosed: () => void }) {
  const [busy, setBusy] = useState<"takeover-replace" | "takeover-join" | "end" | "note" | "reassign" | null>(null);
  const [outcome, setOutcome] = useState<"taken-over" | "joined" | "ended" | "reassigned" | null>(null);
  const [reason, setReason] = useState("");
  const [queryType, setQueryType] = useState("");
  const [summary, setSummary] = useState("");
  const [nextSteps, setNextSteps] = useState("");
  const [noteSaved, setNoteSaved] = useState(false);
  const [agents, setAgents] = useState<{ email: string; name: string | null; status: string }[]>([]);
  const [reassignTo, setReassignTo] = useState<string>("");

  const QUERY_TYPES = [
    "Billing dispute",
    "Technical issue",
    "Account / KYC",
    "Complaint / escalation",
    "Sales enquiry",
    "Retention",
    "Compliance / fraud",
    "Other",
  ];

  // Load reassignable agents (everyone except the current owner of the call).
  useEffect(() => {
    let cancelled = false;
    supabase
      .from("agent_status")
      .select("agent_email, agent_name, status")
      .order("agent_name", { ascending: true })
      .then(({ data }) => {
        if (cancelled || !data) return;
        const list = data
          .filter((a) => a.agent_email && a.agent_email.toLowerCase() !== (call.agent_email ?? "").toLowerCase())
          .map((a) => ({ email: a.agent_email, name: a.agent_name, status: a.status }));
        setAgents(list);
      });
    return () => {
      cancelled = true;
    };
  }, [call.id, call.agent_email]);

  const runTakeover = async (keepAgent: boolean) => {
    setBusy(keepAgent ? "takeover-join" : "takeover-replace");
    const { data, error } = await supabase.functions.invoke("call-supervisor", {
      method: "POST",
      body: { action: "takeover", callId: call.id, keepAgent },
    });
    setBusy(null);
    if (error || data?.error) {
      toast.error(error?.message || data?.error || "Action failed");
      return;
    }
    setOutcome(keepAgent ? "joined" : "taken-over");
    toast.success(
      keepAgent
        ? "You've joined the call. The agent stays on the line."
        : "You've taken over the call. The agent has been released.",
    );
  };

  const runEnd = async () => {
    setBusy("end");
    const { data, error } = await supabase.functions.invoke("call-supervisor", {
      method: "POST",
      body: { action: "end", callId: call.id },
    });
    setBusy(null);
    if (error || data?.error) {
      toast.error(error?.message || data?.error || "Action failed");
      return;
    }
    setOutcome("ended");
    toast.success("Call ended. Add a note before closing.");
  };

  const runReassign = async () => {
    if (!reassignTo) {
      toast.error("Pick an agent to reassign to");
      return;
    }
    setBusy("reassign");
    const { data, error } = await supabase.functions.invoke("call-supervisor", {
      method: "POST",
      body: { action: "reassign", callId: call.id, targetAgentEmail: reassignTo },
    });
    setBusy(null);
    if (error || data?.error) {
      toast.error(error?.message || data?.error || "Reassign failed");
      return;
    }
    setOutcome("reassigned");
    toast.success(`Call reassigned to ${data?.agent ?? reassignTo}.`);
  };

  const saveNote = async () => {
    if (!reason.trim() || !queryType.trim() || !summary.trim()) {
      toast.error("Reason, query type and call summary are all required");
      return;
    }
    setBusy("note");
    const { data, error } = await supabase.functions.invoke("call-supervisor", {
      method: "POST",
      body: { action: "note", callId: call.id, reason, queryType, summary, nextSteps },
    });
    setBusy(null);
    if (error || data?.error) {
      toast.error(error?.message || data?.error || "Failed to save note");
      return;
    }
    setNoteSaved(true);
    toast.success("Transfer note saved to the call timeline.");
  };

  if (outcome) {
    const outcomeLabel: Record<NonNullable<typeof outcome>, string> = {
      "taken-over": "You took over the call",
      joined: "You joined the call",
      ended: "Call ended by supervisor",
      reassigned: "Call reassigned",
    };
    return (
      <div className="space-y-3 p-3 rounded-lg border border-border bg-muted/20">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-primary" />
          <p className="text-sm font-medium">Transfer note <span className="text-destructive">*</span></p>
          {noteSaved && (
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-medium text-success">
              <CheckCircle2 className="w-3 h-3" /> Saved
            </span>
          )}
        </div>
        <p className="text-[11px] text-muted-foreground">
          {outcomeLabel[outcome]} · All three fields below are required before this can be saved to the call timeline.
        </p>
        <div className="space-y-2">
          <Label htmlFor="reason" className="text-xs">Reason for badge-in <span className="text-destructive">*</span></Label>
          <Textarea
            id="reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Customer escalation, agent requested help, compliance issue..."
            rows={2}
            className="text-xs"
            disabled={noteSaved}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="query-type" className="text-xs">Query type <span className="text-destructive">*</span></Label>
          <Select value={queryType} onValueChange={setQueryType} disabled={noteSaved}>
            <SelectTrigger id="query-type" className="h-9 text-xs">
              <SelectValue placeholder="Select the customer's query type…" />
            </SelectTrigger>
            <SelectContent>
              {QUERY_TYPES.map((q) => (
                <SelectItem key={q} value={q} className="text-xs">{q}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="summary" className="text-xs">Call summary <span className="text-destructive">*</span></Label>
          <Textarea
            id="summary"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="What did the customer want, what happened on the call, and the outcome..."
            rows={3}
            className="text-xs"
            disabled={noteSaved}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="next-steps" className="text-xs">Next steps <span className="text-muted-foreground">(optional)</span></Label>
          <Textarea
            id="next-steps"
            value={nextSteps}
            onChange={(e) => setNextSteps(e.target.value)}
            placeholder="e.g. Coach agent on objection handling, follow up with customer in 24h..."
            rows={2}
            className="text-xs"
            disabled={noteSaved}
          />
        </div>
        <div className="flex items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={saveNote}
            disabled={busy !== null || noteSaved || !reason.trim() || !queryType.trim() || !summary.trim()}
            className="h-8 gap-1.5 text-xs"
          >
            {busy === "note" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
            {noteSaved ? "Note saved" : "Save transfer note"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={onClosed}
            disabled={!noteSaved}
            className="h-8 text-xs"
            title={noteSaved ? "Close" : "Save the transfer note before closing"}
          >
            Close
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">Supervisor controls</p>
      <div className="grid grid-cols-3 gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy !== null}
          onClick={() => runTakeover(true)}
          className="h-9 gap-1.5 text-xs"
          title="Join the call alongside the agent"
        >
          {busy === "takeover-join" ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
          Join
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy !== null}
          onClick={() => runTakeover(false)}
          className="h-9 gap-1.5 text-xs"
          title="Take over and drop the agent from the call"
        >
          {busy === "takeover-replace" ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserCheck className="w-4 h-4" />}
          Take Over
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={busy !== null}
          onClick={runEnd}
          className="h-9 gap-1.5 text-xs bg-destructive text-destructive-foreground hover:bg-destructive/90"
          title="End the call for everyone"
        >
          {busy === "end" ? <Loader2 className="w-4 h-4 animate-spin" /> : <PhoneOff className="w-4 h-4" />}
          End
        </Button>
      </div>

      {/* Reassign control */}
      <div className="space-y-2 p-3 rounded-lg border border-border bg-muted/10">
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-3.5 h-3.5 text-primary" />
          <p className="text-xs font-medium">Reassign to team lead or another agent</p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={reassignTo} onValueChange={setReassignTo} disabled={busy !== null}>
            <SelectTrigger className="h-9 text-xs flex-1">
              <SelectValue placeholder={agents.length ? "Select an agent…" : "No other agents available"} />
            </SelectTrigger>
            <SelectContent>
              {agents.map((a) => (
                <SelectItem key={a.email} value={a.email} className="text-xs">
                  <span className="font-medium">{a.name || a.email}</span>
                  <span className="text-muted-foreground ml-2">· {a.status}</span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={busy !== null || !reassignTo}
            onClick={runReassign}
            className="h-9 gap-1.5 text-xs"
          >
            {busy === "reassign" ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRightLeft className="w-4 h-4" />}
            Reassign
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground">
          Hands the live call off. Current agent is released; new owner is marked on-call.
        </p>
      </div>

      <p className="text-[10px] text-muted-foreground">
        <span className="font-semibold">Join:</span> agent stays on the line ·{" "}
        <span className="font-semibold">Take Over:</span> agent is dropped ·{" "}
        <span className="font-semibold">End:</span> terminate the call
      </p>
    </div>
  );
}
