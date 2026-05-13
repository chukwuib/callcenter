// Channel panels for the Admin Dashboard. Each panel is presentation-only
// and accepts the active date range as a prop so the data fetching layer can
// be wired in later. For now each panel renders the same shape (KPI strip +
// detail card) so admins immediately see the channel split with a working
// time-range slicer.
import { Mail, Phone, ShieldCheck, MessageSquare, ArrowUpRight, ArrowDownRight, Clock, TrendingUp } from "lucide-react";
import OnlineUsersPanel from "@/components/admin/OnlineUsersPanel";
import LiveCallsPanel from "@/components/admin/LiveCallsPanel";
import type { DateRange } from "@/components/admin/DashboardSlicers";

interface ChannelProps {
  range: DateRange;
}

function rangeLabel({ from, to }: DateRange) {
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return `${fmt(from)} – ${fmt(to)}`;
}

function StatGrid({ stats }: { stats: { label: string; value: string; change: string; up: boolean; color: string; icon: typeof Phone }[] }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {stats.map((s) => (
        <div key={s.label} className="stat-card flex items-start justify-between">
          <div>
            <p className="text-xs text-muted-foreground mb-1">{s.label}</p>
            <p className={`text-2xl font-display font-bold ${s.color}`}>{s.value}</p>
            <div className="flex items-center gap-1 mt-2 text-xs">
              {s.up ? <ArrowUpRight className="w-3 h-3 text-success" /> : <ArrowDownRight className="w-3 h-3 text-warning" />}
              <span className={s.up ? "text-success" : "text-warning"}>{s.change}</span>
            </div>
          </div>
          <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
            <s.icon className="w-5 h-5 text-muted-foreground" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CallsPanel({ range }: ChannelProps) {
  const stats = [
    { label: "Total Calls", value: "247", change: "+12%", up: true, color: "text-primary", icon: Phone },
    { label: "Avg Handle Time", value: "3:42", change: "-8%", up: true, color: "text-secondary", icon: Clock },
    { label: "SLA Performance", value: "93.2%", change: "+1.4%", up: true, color: "text-success", icon: TrendingUp },
    { label: "Abandoned", value: "11", change: "-3", up: true, color: "text-warning", icon: ArrowDownRight },
  ];
  return (
    <div className="space-y-6">
      <p className="text-xs text-muted-foreground">Call performance for {rangeLabel(range)}</p>
      <StatGrid stats={stats} />
      <LiveCallsPanel />
      <OnlineUsersPanel />
    </div>
  );
}

export function EmailsPanel({ range }: ChannelProps) {
  const stats = [
    { label: "Emails Received", value: "189", change: "+22", up: true, color: "text-info", icon: Mail },
    { label: "Avg First Reply", value: "14m", change: "-12%", up: true, color: "text-success", icon: Clock },
    { label: "Resolved", value: "162", change: "+18", up: true, color: "text-primary", icon: TrendingUp },
    { label: "Backlog", value: "27", change: "+4", up: false, color: "text-warning", icon: ArrowUpRight },
  ];
  return (
    <div className="space-y-6">
      <p className="text-xs text-muted-foreground">Email queue and response times for {rangeLabel(range)}</p>
      <StatGrid stats={stats} />
      <div className="stat-card">
        <h4 className="font-display font-semibold mb-3">Top Email Topics</h4>
        <div className="space-y-2">
          {[
            { topic: "Billing & Invoices", count: 64, sla: 96 },
            { topic: "Account Access", count: 41, sla: 88 },
            { topic: "Service Requests", count: 38, sla: 92 },
            { topic: "Complaints", count: 22, sla: 78 },
            { topic: "General Enquiry", count: 24, sla: 95 },
          ].map((t) => (
            <div key={t.topic} className="flex items-center justify-between py-2 border-b border-border last:border-0 text-sm">
              <span className="font-medium">{t.topic}</span>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span>{t.count} threads</span>
                <span className={`font-semibold ${t.sla >= 90 ? "text-success" : t.sla >= 80 ? "text-warning" : "text-destructive"}`}>
                  {t.sla}% SLA
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function QAPanel({ range }: ChannelProps) {
  const stats = [
    { label: "Calls Scored", value: "184", change: "+9", up: true, color: "text-primary", icon: ShieldCheck },
    { label: "Avg QA Score", value: "87.4%", change: "+2.1%", up: true, color: "text-success", icon: TrendingUp },
    { label: "Failed Audits", value: "7", change: "-2", up: true, color: "text-warning", icon: ArrowDownRight },
    { label: "Coaching Sessions", value: "12", change: "+3", up: true, color: "text-info", icon: Clock },
  ];
  return (
    <div className="space-y-6">
      <p className="text-xs text-muted-foreground">Quality assurance scores for {rangeLabel(range)}</p>
      <StatGrid stats={stats} />
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="stat-card">
          <h4 className="font-display font-semibold mb-3">Score Distribution</h4>
          <div className="space-y-2 text-sm">
            {[
              { band: "Excellent (90-100%)", count: 96, color: "bg-success" },
              { band: "Good (80-89%)", count: 64, color: "bg-primary" },
              { band: "Needs work (70-79%)", count: 17, color: "bg-warning" },
              { band: "Failing (<70%)", count: 7, color: "bg-destructive" },
            ].map((b) => {
              const total = 184;
              const pct = Math.round((b.count / total) * 100);
              return (
                <div key={b.band} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span>{b.band}</span>
                    <span className="text-muted-foreground">{b.count} ({pct}%)</span>
                  </div>
                  <div className="h-2 rounded-full bg-muted overflow-hidden">
                    <div className={`h-full ${b.color}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="stat-card">
          <h4 className="font-display font-semibold mb-3">Common Coaching Themes</h4>
          <ul className="space-y-2 text-sm">
            {[
              "Active listening & empathy phrasing",
              "Compliance disclosure for billing changes",
              "Reducing dead air during account look-ups",
              "Closing the call with confirmation summary",
              "Cross-sell opportunity recognition",
            ].map((item) => (
              <li key={item} className="flex items-start gap-2 py-1.5 border-b border-border last:border-0">
                <ShieldCheck className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export function SocialPanel({ range }: ChannelProps) {
  const stats = [
    { label: "Inbound Messages", value: "92", change: "+18", up: true, color: "text-info", icon: MessageSquare },
    { label: "Avg Response", value: "6m", change: "-22%", up: true, color: "text-success", icon: Clock },
    { label: "Sentiment +ve", value: "71%", change: "+4%", up: true, color: "text-success", icon: TrendingUp },
    { label: "Escalations", value: "5", change: "-1", up: true, color: "text-warning", icon: ArrowDownRight },
  ];
  return (
    <div className="space-y-6">
      <p className="text-xs text-muted-foreground">Social media interactions for {rangeLabel(range)}</p>
      <StatGrid stats={stats} />
      <div className="stat-card">
        <h4 className="font-display font-semibold mb-3">Channel Breakdown</h4>
        <div className="space-y-2">
          {[
            { channel: "WhatsApp", count: 43, sentiment: "Positive", color: "text-success" },
            { channel: "Facebook Messenger", count: 28, sentiment: "Mixed", color: "text-warning" },
            { channel: "Instagram DM", count: 12, sentiment: "Positive", color: "text-success" },
            { channel: "Twitter/X DM", count: 9, sentiment: "Negative", color: "text-destructive" },
          ].map((c) => (
            <div key={c.channel} className="flex items-center justify-between py-2 border-b border-border last:border-0 text-sm">
              <span className="font-medium">{c.channel}</span>
              <div className="flex items-center gap-4 text-xs">
                <span className="text-muted-foreground">{c.count} msgs</span>
                <span className={`font-semibold ${c.color}`}>{c.sentiment}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
