import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import {
  Phone, PhoneIncoming, PhoneOutgoing, PhoneOff, Mic, MicOff,
  Pause, Play, Mail, MessageSquare, Clock, LogOut, User,
  HeadphonesIcon, Volume2, Hash, ArrowUpRight, ChevronRight, Loader2
} from "lucide-react";
import hero1 from "@/assets/hero-1.jpeg";


type AgentStatus = "available" | "busy" | "away" | "wrap-up";

interface QueuedInteraction {
  id: string;
  type: "call" | "email" | "social";
  from: string;
  queue: string;
  waitTime: string;
  priority: "high" | "medium" | "low";
}

const QUEUED: QueuedInteraction[] = [
  { id: "1", type: "call", from: "+234 803 456 7890", queue: "Sales", waitTime: "0:23", priority: "high" },
  { id: "2", type: "email", from: "john@acme.com", queue: "Support", waitTime: "3:12", priority: "medium" },
  { id: "3", type: "social", from: "@chidinma_k", queue: "Social", waitTime: "1:05", priority: "low" },
  { id: "4", type: "call", from: "+234 901 234 5678", queue: "Support", waitTime: "0:45", priority: "medium" },
  { id: "5", type: "call", from: "+234 705 678 1234", queue: "Sales", waitTime: "0:08", priority: "high" },
];

const RECENT_CALLS = [
  { from: "+234 812 345 6789", duration: "4:23", type: "inbound", disposition: "Resolved", time: "2 min ago" },
  { from: "+234 903 456 7890", duration: "2:15", type: "outbound", disposition: "Follow-up", time: "18 min ago" },
  { from: "ayo@company.ng", duration: "—", type: "email", disposition: "Replied", time: "25 min ago" },
  { from: "+234 816 789 0123", duration: "6:42", type: "inbound", disposition: "Escalated", time: "41 min ago" },
];

export default function AgentDashboard() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [status, setStatus] = useState<AgentStatus>("available");
  const [onCall, setOnCall] = useState(false);
  const [muted, setMuted] = useState(false);
  const [held, setHeld] = useState(false);
  const [callTimer, setCallTimer] = useState("0:00");
  const [currentCaller, setCurrentCaller] = useState("");
  const [dialNumber, setDialNumber] = useState("");
  const [dialing, setDialing] = useState(false);
  const intervalRef = useRef<number | null>(null);

  // Sync presence to backend whenever status changes
  useEffect(() => {
    if (!user?.email) return;
    const apiStatus = status === "wrap-up" ? "busy" : status;
    supabase.functions
      .invoke("agent-status", {
        method: "POST",
        body: { agentEmail: user.email, agentName: user.name, status: apiStatus },
      })
      .catch((e) => console.error("presence sync failed", e));
  }, [status, user?.email, user?.name]);

  const handleLogout = async () => {
    if (user?.email) {
      await supabase.functions.invoke("agent-status", {
        method: "POST",
        body: { agentEmail: user.email, agentName: user.name, status: "offline" },
      }).catch(() => {});
    }
    await signOut();
    navigate("/");
  };

  const startTimer = () => {
    setCallTimer("0:00");
    let seconds = 0;
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    intervalRef.current = window.setInterval(() => {
      seconds++;
      const m = Math.floor(seconds / 60);
      const s = seconds % 60;
      setCallTimer(`${m}:${s.toString().padStart(2, "0")}`);
    }, 1000);
  };

  const acceptCall = (interaction: QueuedInteraction) => {
    setOnCall(true);
    setStatus("busy");
    setCurrentCaller(interaction.from);
    startTimer();
  };

  const endCall = () => {
    if (intervalRef.current) window.clearInterval(intervalRef.current);
    setOnCall(false);
    setStatus("wrap-up");
    setMuted(false);
    setHeld(false);
    setTimeout(() => setStatus("available"), 3000);
  };

  const handleDial = async () => {
    const trimmed = dialNumber.trim();
    if (!/^\+\d{7,15}$/.test(trimmed)) {
      toast({ title: "Invalid number", description: "Use E.164 format, e.g. +234803...", variant: "destructive" });
      return;
    }
    setDialing(true);
    try {
      const { data, error } = await supabase.functions.invoke("outbound-call", {
        method: "POST",
        body: { to: trimmed, agentEmail: user?.email },
      });
      if (error) throw error;
      if ((data as { error?: string })?.error) throw new Error((data as { error: string }).error);
      toast({ title: "Call initiated", description: `Dialing ${trimmed}...` });
      setOnCall(true);
      setStatus("busy");
      setCurrentCaller(trimmed);
      startTimer();
      setDialNumber("");
    } catch (err) {
      toast({
        title: "Call failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "destructive",
      });
    } finally {
      setDialing(false);
    }
  };

  const statusColors: Record<AgentStatus, string> = {
    available: "status-available",
    busy: "status-busy",
    away: "status-away",
    "wrap-up": "status-away",
  };

  return (
    <div className="min-h-screen bg-background">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-background/90 backdrop-blur-md border-b border-border">
        <div className="px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-lg bg-primary flex items-center justify-center">
              <Phone className="w-3.5 h-3.5 text-primary-foreground" />
            </div>
            <span className="font-display font-bold text-sm">PulsePoint.ng</span>
            <span className="text-xs text-muted-foreground">— Agent Console</span>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className={`status-dot ${statusColors[status]}`} />
              <select
                value={status}
                onChange={(e) => !onCall && setStatus(e.target.value as AgentStatus)}
                className="text-xs bg-transparent border-none font-medium capitalize focus:outline-none cursor-pointer"
                disabled={onCall}
              >
                <option value="available">Available</option>
                <option value="away">Away</option>
              </select>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center text-xs font-bold text-primary">
                {user?.name?.charAt(0)}
              </div>
              <span className="text-sm font-medium hidden sm:inline">{user?.name}</span>
            </div>
            <Button variant="ghost" size="sm" onClick={handleLogout} className="text-muted-foreground hover:text-foreground gap-1">
              <LogOut className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      </header>

      <div className="grid lg:grid-cols-[1fr_360px] gap-0 min-h-[calc(100vh-3.5rem)]">
        {/* Main Area */}
        <div className="p-6 space-y-6 overflow-auto">
          
          {/* Call Control Panel */}
          {onCall ? (
            <div className="stat-card border-success/30 bg-success/5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <div className="relative">
                    <div className="w-12 h-12 rounded-full bg-success/20 flex items-center justify-center">
                      <PhoneIncoming className="w-6 h-6 text-success" />
                    </div>
                  </div>
                  <div>
                    <p className="font-display font-semibold">{currentCaller}</p>
                    <p className="text-sm text-muted-foreground">Active Call · {callTimer}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xs text-muted-foreground">DID</p>
                  <p className="text-xs font-mono">+2342017001132</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant={muted ? "destructive" : "outline"}
                  onClick={() => setMuted(!muted)}
                  className="gap-1 active:scale-[0.97] transition-all"
                >
                  {muted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  {muted ? "Unmute" : "Mute"}
                </Button>
                <Button
                  size="sm"
                  variant={held ? "secondary" : "outline"}
                  onClick={() => setHeld(!held)}
                  className="gap-1 active:scale-[0.97] transition-all"
                >
                  {held ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  {held ? "Resume" : "Hold"}
                </Button>
                <Button size="sm" variant="outline" className="gap-1 active:scale-[0.97] transition-all">
                  <ArrowUpRight className="w-3.5 h-3.5" /> Transfer
                </Button>
                <Button size="sm" variant="outline" className="gap-1 active:scale-[0.97] transition-all">
                  <Hash className="w-3.5 h-3.5" /> Dialpad
                </Button>
                <Button size="sm" variant="outline" className="gap-1 active:scale-[0.97] transition-all">
                  <Volume2 className="w-3.5 h-3.5" /> Volume
                </Button>
                <div className="flex-1" />
                <Button
                  size="sm"
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90 gap-1 active:scale-[0.97] transition-all"
                  onClick={endCall}
                >
                  <PhoneOff className="w-3.5 h-3.5" /> End Call
                </Button>
              </div>
            </div>
          ) : (
            <div className="stat-card flex items-center gap-4">
              <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center">
                <HeadphonesIcon className="w-6 h-6 text-muted-foreground" />
              </div>
              <div>
                <p className="font-display font-semibold">
                  {status === "wrap-up" ? "Wrap-Up Time" : "Ready for Interactions"}
                </p>
                <p className="text-sm text-muted-foreground">
                  {status === "wrap-up" ? "Complete disposition before next call" : "Select an interaction from the queue to begin"}
                </p>
              </div>
            </div>
          )}

          {/* My Stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: "Handled Today", value: "23", icon: Phone },
              { label: "Avg Handle Time", value: "3:42", icon: Clock },
              { label: "CSAT Score", value: "4.7/5", icon: User },
              { label: "Outbound Calls", value: "8", icon: PhoneOutgoing },
            ].map((s) => (
              <div key={s.label} className="stat-card !p-4">
                <div className="flex items-center gap-2 mb-1">
                  <s.icon className="w-3.5 h-3.5 text-muted-foreground" />
                  <span className="text-xs text-muted-foreground">{s.label}</span>
                </div>
                <p className="text-xl font-display font-bold">{s.value}</p>
              </div>
            ))}
          </div>

          {/* Recent Activity */}
          <div className="stat-card">
            <h4 className="font-display font-semibold mb-4">Recent Activity</h4>
            <div className="space-y-2">
              {RECENT_CALLS.map((c, i) => (
                <div key={i} className="flex items-center justify-between py-2.5 border-b border-border last:border-0">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-muted flex items-center justify-center">
                      {c.type === "inbound" ? <PhoneIncoming className="w-4 h-4 text-success" /> :
                       c.type === "outbound" ? <PhoneOutgoing className="w-4 h-4 text-primary" /> :
                       <Mail className="w-4 h-4 text-info" />}
                    </div>
                    <div>
                      <p className="text-sm font-medium">{c.from}</p>
                      <p className="text-xs text-muted-foreground">{c.time} · {c.duration}</p>
                    </div>
                  </div>
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                    c.disposition === "Resolved" ? "bg-success/10 text-success" :
                    c.disposition === "Escalated" ? "bg-destructive/10 text-destructive" :
                    "bg-primary/10 text-primary"
                  }`}>{c.disposition}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Agent photo section */}
          <div className="rounded-xl overflow-hidden h-48">
            <img src={hero1} alt="PulsePoint workspace" className="w-full h-full object-cover" />
          </div>
        </div>

        {/* Queue Sidebar */}
        <aside className="border-l border-border bg-muted/20 p-4 overflow-auto">
          <h4 className="font-display font-semibold text-sm mb-1">Interaction Queue</h4>
          <p className="text-xs text-muted-foreground mb-4">{QUEUED.length} waiting</p>

          <div className="space-y-2">
            {QUEUED.map((q) => (
              <div key={q.id} className="bg-background rounded-lg border border-border p-3 hover:shadow-sm transition-shadow">
                <div className="flex items-start justify-between mb-2">
                  <div className="flex items-center gap-2">
                    {q.type === "call" ? <Phone className="w-3.5 h-3.5 text-primary" /> :
                     q.type === "email" ? <Mail className="w-3.5 h-3.5 text-info" /> :
                     <MessageSquare className="w-3.5 h-3.5 text-highlight" />}
                    <span className="text-sm font-medium">{q.from}</span>
                  </div>
                  <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${
                    q.priority === "high" ? "bg-destructive/10 text-destructive" :
                    q.priority === "medium" ? "bg-warning/10 text-warning" :
                    "bg-muted text-muted-foreground"
                  }`}>{q.priority}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground mb-2">
                  <span>{q.queue} Queue</span>
                  <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> {q.waitTime}</span>
                </div>
                {!onCall && (
                  <Button
                    size="sm"
                    className="w-full h-7 text-xs bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.97] transition-all gap-1"
                    onClick={() => acceptCall(q)}
                  >
                    Accept <ChevronRight className="w-3 h-3" />
                  </Button>
                )}
              </div>
            ))}
          </div>

          {/* Outbound Dialer */}
          <div className="mt-6 p-3 rounded-lg border border-border bg-background">
            <h4 className="font-display font-semibold text-sm mb-2">Quick Dial</h4>
            <div className="flex gap-2">
              <input
                type="tel"
                value={dialNumber}
                onChange={(e) => setDialNumber(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !dialing) handleDial(); }}
                placeholder="+234..."
                disabled={dialing || onCall}
                className="flex-1 text-sm px-3 py-1.5 rounded-lg border border-border bg-background focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
              />
              <Button
                size="sm"
                onClick={handleDial}
                disabled={dialing || onCall || !dialNumber.trim()}
                className="bg-success text-success-foreground hover:bg-success/90 active:scale-[0.97] transition-all"
              >
                {dialing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PhoneOutgoing className="w-3.5 h-3.5" />}
              </Button>
            </div>
            <p className="text-[10px] text-muted-foreground mt-1">Caller ID: +2342017001132 · Africa's Talking</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
