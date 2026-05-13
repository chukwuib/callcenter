import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import {
  Phone, BarChart3, Users, Settings, LogOut,
  Mail, MessageSquare,
  CheckCircle, Globe, Shield, Mic,
  AlertTriangle, MoreHorizontal, Search, UserCog, Swords,
  Bot, PhoneOutgoing, Tag, ListOrdered,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import UserManagementView from "@/components/admin/UserManagementView";
import InboundAISetupView from "@/components/admin/InboundAISetupView";
import OutboundCampaignsView from "@/components/admin/OutboundCampaignsView";
import RoutingRulesView from "@/components/admin/RoutingRulesView";
import SkillsView from "@/components/admin/SkillsView";
import QueuesView from "@/components/admin/QueuesView";
import DashboardSlicers, {
  type DashboardChannel, type RangeSelection, rangeForPreset,
} from "@/components/admin/DashboardSlicers";
import {
  CallsPanel, EmailsPanel, QAPanel, SocialPanel,
} from "@/components/admin/dashboard/ChannelPanels";



const NAV_ITEMS = [
  { icon: BarChart3, label: "Dashboard", key: "dashboard" },
  { icon: ListOrdered, label: "Routing Rules", key: "acd" },
  { icon: Phone, label: "Queues", key: "queues" },
  { icon: Tag, label: "Skills", key: "skills" },
  { icon: Users, label: "Agents", key: "agents" },
  { icon: UserCog, label: "User Management", key: "users" },
  { icon: Swords, label: "W.A.R. Room", key: "war-room" },
  { icon: Bot, label: "Inbound AI Setup", key: "inbound-ai" },
  { icon: PhoneOutgoing, label: "Outbound Campaigns", key: "outbound" },
  { icon: Globe, label: "Channels", key: "channels" },
  { icon: Settings, label: "Configuration", key: "config" },
];

const MOCK_AGENTS = [
  { id: "1", name: "Chidi Nnamdi", status: "available" as const, calls: 23, avgTime: "3:42", csat: 4.7 },
  { id: "2", name: "Ngozi Eze", status: "busy" as const, calls: 18, avgTime: "4:15", csat: 4.9 },
  { id: "3", name: "Emeka Obi", status: "away" as const, calls: 15, avgTime: "3:58", csat: 4.5 },
  { id: "4", name: "Funke Adeyemi", status: "available" as const, calls: 21, avgTime: "3:21", csat: 4.8 },
  { id: "5", name: "Tunde Bakare", status: "busy" as const, calls: 19, avgTime: "4:02", csat: 4.6 },
  { id: "6", name: "Amara Okoro", status: "offline" as const, calls: 0, avgTime: "—", csat: 4.4 },
];


export default function AdminDashboard() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const isApprover = user?.role === "approver";
  const navItems = isApprover
    ? NAV_ITEMS.filter((n) => n.key === "users")
    : NAV_ITEMS;
  const [activeTab, setActiveTab] = useState(isApprover ? "users" : "dashboard");

  const handleLogout = async () => { await signOut(); navigate("/"); };

  return (
    <div className="min-h-screen flex bg-background">
      {/* Sidebar */}
      <aside className="w-64 bg-foreground text-white flex flex-col flex-shrink-0">
        <div className="p-6 flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Phone className="w-4 h-4 text-primary-foreground" />
          </div>
          <span className="font-display font-bold">PulsePoint.ng</span>
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {navItems.map((item) => (
            <button
              key={item.key}
              onClick={() => {
                if (item.key === "war-room") {
                  navigate("/admin/war-room");
                  return;
                }
                setActiveTab(item.key);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === item.key ? "bg-primary text-primary-foreground" : "text-white/60 hover:text-white hover:bg-white/10"
              }`}
            >
              <item.icon className="w-4 h-4" /> {item.label}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-white/10">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-9 h-9 rounded-full bg-primary/20 flex items-center justify-center text-sm font-bold text-primary">
              {user?.name?.charAt(0)}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-medium truncate">{user?.name}</div>
              <div className="text-xs text-white/50 flex items-center gap-1">
                <Shield className="w-3 h-3" /> {isApprover ? "Approver" : "Admin"}
              </div>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="w-full text-white/60 hover:text-white hover:bg-white/10 justify-start gap-2" onClick={handleLogout}>
            <LogOut className="w-4 h-4" /> Sign Out
          </Button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto">
        <header className="sticky top-0 z-10 bg-background/90 backdrop-blur-md border-b border-border px-8 h-16 flex items-center justify-between">
          <h3 className="font-display">{NAV_ITEMS.find(n => n.key === activeTab)?.label}</h3>
          <div className="flex items-center gap-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input placeholder="Search..." className="pl-9 w-64 h-9 text-sm" />
            </div>
          </div>
        </header>

        <div className="p-8">
          {activeTab === "dashboard" && <DashboardView />}
          {activeTab === "acd" && <RoutingRulesView />}
          {activeTab === "queues" && <QueuesView />}
          {activeTab === "skills" && <SkillsView />}
          {activeTab === "agents" && <AgentsView />}
          {activeTab === "users" && <UserManagementView />}
          {activeTab === "inbound-ai" && <InboundAISetupView />}
          {activeTab === "outbound" && <OutboundCampaignsView />}
          {activeTab === "channels" && <ChannelsView />}
          {activeTab === "config" && <ConfigView />}
        </div>
      </main>
    </div>
  );
}

function DashboardView() {
  const [channel, setChannel] = useState<DashboardChannel>("calls");
  const [selection, setSelection] = useState<RangeSelection>({
    preset: "week",
    range: rangeForPreset("week"),
  });

  return (
    <div className="space-y-6">
      <DashboardSlicers
        selection={selection}
        onChange={setSelection}
        channel={channel}
        onChannelChange={setChannel}
      />

      {channel === "calls" && <CallsPanel range={selection.range} />}
      {channel === "emails" && <EmailsPanel range={selection.range} />}
      {channel === "qa" && <QAPanel range={selection.range} />}
      {channel === "social" && <SocialPanel range={selection.range} />}
    </div>
  );
}


function AgentsView() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">Manage agent profiles, skills, and performance metrics</p>
        <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90 active:scale-[0.97] transition-all">
          + Add Agent
        </Button>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {MOCK_AGENTS.map((a) => (
          <div key={a.id} className="stat-card">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3">
                <div className="relative">
                  <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-bold text-primary">
                    {a.name.split(" ").map(n => n[0]).join("")}
                  </div>
                  <span className={`absolute -bottom-0.5 -right-0.5 status-dot status-${a.status} ring-2 ring-background`} />
                </div>
                <div>
                  <p className="text-sm font-medium">{a.name}</p>
                  <p className="text-xs text-muted-foreground capitalize">{a.status}</p>
                </div>
              </div>
              <button className="text-muted-foreground hover:text-foreground"><MoreHorizontal className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-lg bg-muted/50">
                <p className="text-sm font-bold">{a.calls}</p>
                <p className="text-[10px] text-muted-foreground">Calls</p>
              </div>
              <div className="p-2 rounded-lg bg-muted/50">
                <p className="text-sm font-bold">{a.avgTime}</p>
                <p className="text-[10px] text-muted-foreground">Avg Time</p>
              </div>
              <div className="p-2 rounded-lg bg-muted/50">
                <p className="text-sm font-bold">{a.csat}</p>
                <p className="text-[10px] text-muted-foreground">CSAT</p>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ChannelsView() {
  const channels = [
    { name: "Voice (DID)", number: "+234 201 330 2659", type: "Inbound/Outbound", status: "active", icon: Phone, interactions: 189 },
    { name: "Email", number: "support@pulsepoint.ng", type: "Inbound", status: "active", icon: Mail, interactions: 67 },
    { name: "WhatsApp", number: "+234 201 330 2659", type: "Inbound/Outbound", status: "active", icon: MessageSquare, interactions: 43 },
    { name: "Facebook Messenger", number: "PulsePoint.ng", type: "Inbound", status: "active", icon: Globe, interactions: 28 },
    { name: "Instagram DM", number: "@pulsepointng", type: "Inbound", status: "pending", icon: Globe, interactions: 12 },
    { name: "Twitter/X DM", number: "@pulsepointng", type: "Inbound", status: "active", icon: Globe, interactions: 9 },
  ];

  return (
    <div className="space-y-6">
      <p className="text-muted-foreground text-sm">Manage omnichannel routing for voice, email, and social media</p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {channels.map((ch) => (
          <div key={ch.name} className="stat-card">
            <div className="flex items-start justify-between mb-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <ch.icon className="w-5 h-5 text-primary" />
              </div>
              <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${
                ch.status === "active" ? "bg-success/10 text-success" : "bg-warning/10 text-warning"
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${ch.status === "active" ? "bg-success" : "bg-warning"}`} />
                {ch.status === "active" ? "Active" : "Pending"}
              </span>
            </div>
            <h4 className="font-semibold text-sm">{ch.name}</h4>
            <p className="text-xs text-muted-foreground mt-0.5 font-mono">{ch.number}</p>
            <div className="flex items-center justify-between mt-3 pt-3 border-t border-border text-xs">
              <span className="text-muted-foreground">{ch.type}</span>
              <span className="font-medium">{ch.interactions} today</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function ConfigView() {
  return (
    <div className="space-y-6">
      <p className="text-muted-foreground text-sm">System configuration and DID management</p>

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="stat-card space-y-4">
          <h4 className="font-display font-semibold">DID Configuration</h4>
          <div className="space-y-3">
            <div className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
              <div>
                <p className="text-sm font-medium">Primary DID</p>
                <p className="text-xs text-muted-foreground font-mono">+234 201 330 2659</p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
                <CheckCircle className="w-3 h-3" /> Active
              </span>
            </div>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between py-1"><span className="text-muted-foreground">Inbound Routing</span><span>Sales Inbound Queue</span></div>
              <div className="flex justify-between py-1"><span className="text-muted-foreground">Outbound Caller ID</span><span className="font-mono">+2342017001132</span></div>
              <div className="flex justify-between py-1"><span className="text-muted-foreground">Recording</span><span>Enabled</span></div>
              <div className="flex justify-between py-1"><span className="text-muted-foreground">IVR</span><span>Main Menu Flow</span></div>
            </div>
          </div>
        </div>

        <div className="stat-card space-y-4">
          <h4 className="font-display font-semibold">System Settings</h4>
          <div className="space-y-3 text-sm">
            {[
              { label: "Wrap-Up Time", value: "30 seconds" },
              { label: "Max Queue Wait", value: "300 seconds" },
              { label: "Auto-Answer", value: "Enabled" },
              { label: "Call Recording", value: "All Calls" },
              { label: "Screen Recording", value: "QA Flagged" },
              { label: "Timezone", value: "WAT (UTC+1)" },
              { label: "Language", value: "English, Yoruba, Igbo" },
              { label: "CSAT Survey", value: "Post-Call IVR" },
            ].map((s) => (
              <div key={s.label} className="flex justify-between py-1 border-b border-border last:border-0">
                <span className="text-muted-foreground">{s.label}</span>
                <span className="font-medium">{s.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="stat-card">
        <h4 className="font-display font-semibold mb-3">Security & Compliance</h4>
        <div className="grid sm:grid-cols-3 gap-4">
          {[
            { icon: Shield, title: "PCI DSS", desc: "Payment data masked during calls" },
            { icon: Mic, title: "NDPR Compliant", desc: "Nigeria Data Protection Regulation" },
            { icon: AlertTriangle, title: "Fraud Detection", desc: "AI-powered call anomaly detection" },
          ].map((s) => (
            <div key={s.title} className="flex items-start gap-3 p-3 rounded-lg bg-muted/50">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0">
                <s.icon className="w-4 h-4 text-primary" />
              </div>
              <div>
                <p className="text-sm font-medium">{s.title}</p>
                <p className="text-xs text-muted-foreground">{s.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

