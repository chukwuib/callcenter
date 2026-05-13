import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { toast } from "sonner";
import { Plus, Play, Pause, Upload, Loader2, ChevronRight, Trash2 } from "lucide-react";

type Campaign = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  llm_model: string;
  voice_id: string | null;
  language: string;
  script_prompt: string;
  opening_line: string;
  goal: string | null;
  max_concurrent_calls: number;
  max_call_duration_seconds: number;
  scheduled_start: string | null;
  total_contacts: number;
  completed_calls: number;
  successful_calls: number;
  failed_calls: number;
  created_at: string;
};

type Contact = {
  id: string;
  phone_number: string;
  display_name: string | null;
  status: string;
  attempts: number;
  last_attempt_at: string | null;
};

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "ha", label: "Hausa" },
  { code: "ig", label: "Igbo" },
  { code: "yo", label: "Yoruba" },
];

export default function OutboundCampaignsView() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Campaign | null>(null);
  const [createOpen, setCreateOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data } = await supabase
      .from("outbound_campaigns")
      .select("*")
      .order("created_at", { ascending: false });
    setCampaigns((data as Campaign[]) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (selected) {
    return <CampaignDetail campaign={selected} onBack={() => { setSelected(null); load(); }} />;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">AI-powered outbound campaigns. Bulk dial and conversational follow-up.</p>
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-primary text-primary-foreground hover:bg-primary/90">
              <Plus className="w-4 h-4 mr-2" /> New Campaign
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Create Outbound Campaign</DialogTitle>
            </DialogHeader>
            <NewCampaignForm onCreated={() => { setCreateOpen(false); load(); }} />
          </DialogContent>
        </Dialog>
      </div>

      {campaigns.length === 0 ? (
        <div className="stat-card text-center py-12">
          <p className="text-muted-foreground">No campaigns yet. Create your first AI outbound campaign.</p>
        </div>
      ) : (
        <div className="grid gap-4">
          {campaigns.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelected(c)}
              className="stat-card text-left hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <h4 className="font-semibold">{c.name}</h4>
                    <Badge variant={
                      c.status === "running" ? "default" :
                      c.status === "completed" ? "secondary" :
                      c.status === "paused" ? "outline" : "secondary"
                    }>{c.status}</Badge>
                  </div>
                  {c.description && <p className="text-sm text-muted-foreground mb-3">{c.description}</p>}
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span>{c.total_contacts} contacts</span>
                    <span>{c.completed_calls} completed</span>
                    <span>{c.successful_calls} successful</span>
                    <span>{c.max_concurrent_calls} concurrent</span>
                    <span>{LANGUAGES.find((l) => l.code === c.language)?.label}</span>
                  </div>
                  {c.total_contacts > 0 && (
                    <Progress value={(c.completed_calls / c.total_contacts) * 100} className="mt-3 h-1.5" />
                  )}
                </div>
                <ChevronRight className="w-5 h-5 text-muted-foreground flex-shrink-0" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function NewCampaignForm({ onCreated }: { onCreated: () => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [language, setLanguage] = useState("en");
  const [script, setScript] = useState("");
  const [opening, setOpening] = useState("");
  const [goal, setGoal] = useState("");
  const [concurrent, setConcurrent] = useState(1);
  const [maxDuration, setMaxDuration] = useState(300);
  const [scheduled, setScheduled] = useState("");
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {
    if (!name.trim() || !script.trim() || !opening.trim()) {
      toast.error("Name, script, and opening line are required");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("outbound_campaigns").insert({
      name,
      description: description || null,
      language,
      script_prompt: script,
      opening_line: opening,
      goal: goal || null,
      max_concurrent_calls: concurrent,
      max_call_duration_seconds: maxDuration,
      scheduled_start: scheduled ? new Date(scheduled).toISOString() : null,
      status: "draft",
    });
    setSaving(false);
    if (error) {
      toast.error("Failed to create", { description: error.message });
    } else {
      toast.success("Campaign created");
      onCreated();
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Campaign name</Label>
        <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Q2 Customer Survey" />
      </div>
      <div className="space-y-2">
        <Label>Description</Label>
        <Input value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Language</Label>
          <Select value={language} onValueChange={setLanguage}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {LANGUAGES.map((l) => <SelectItem key={l.code} value={l.code}>{l.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label>Goal (optional)</Label>
          <Input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="e.g. book appointment" />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Opening line</Label>
        <Input
          value={opening}
          onChange={(e) => setOpening(e.target.value)}
          placeholder="Hi, this is Aisha calling from ..."
        />
      </div>
      <div className="space-y-2">
        <Label>AI script / system prompt</Label>
        <Textarea
          value={script}
          onChange={(e) => setScript(e.target.value)}
          rows={6}
          placeholder="You are calling on behalf of ... Your goal is ... If they say ..."
        />
      </div>
      <div className="grid grid-cols-3 gap-4">
        <div className="space-y-2">
          <Label>Concurrent calls</Label>
          <Input type="number" min={1} value={concurrent} onChange={(e) => setConcurrent(parseInt(e.target.value) || 1)} />
        </div>
        <div className="space-y-2">
          <Label>Max duration (s)</Label>
          <Input type="number" value={maxDuration} onChange={(e) => setMaxDuration(parseInt(e.target.value) || 300)} />
        </div>
        <div className="space-y-2">
          <Label>Scheduled start</Label>
          <Input type="datetime-local" value={scheduled} onChange={(e) => setScheduled(e.target.value)} />
        </div>
      </div>
      <Button onClick={handleCreate} disabled={saving} className="w-full">
        {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
        Create Campaign
      </Button>
    </div>
  );
}

function CampaignDetail({ campaign, onBack }: { campaign: Campaign; onBack: () => void }) {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [csvText, setCsvText] = useState("");
  const [adding, setAdding] = useState(false);
  const [running, setRunning] = useState(false);

  const load = async () => {
    const { data } = await supabase
      .from("campaign_contacts")
      .select("*")
      .eq("campaign_id", campaign.id)
      .order("created_at", { ascending: false })
      .limit(200);
    setContacts((data as Contact[]) ?? []);
  };

  useEffect(() => {
    load();
    const interval = setInterval(load, 5000);
    return () => clearInterval(interval);
  }, [campaign.id]);

  const addContacts = async () => {
    if (!csvText.trim()) return;
    setAdding(true);
    const lines = csvText.split("\n").map((l) => l.trim()).filter(Boolean);
    const rows = lines.map((line) => {
      const [phone, ...nameParts] = line.split(",").map((p) => p.trim());
      return {
        campaign_id: campaign.id,
        phone_number: phone,
        display_name: nameParts.join(" ") || null,
        status: "pending",
      };
    }).filter((r) => /^\+\d{7,15}$/.test(r.phone_number));

    if (rows.length === 0) {
      toast.error("No valid E.164 phone numbers found");
      setAdding(false);
      return;
    }

    const { error } = await supabase.from("campaign_contacts").insert(rows);
    if (error) {
      toast.error("Failed", { description: error.message });
    } else {
      await supabase
        .from("outbound_campaigns")
        .update({ total_contacts: campaign.total_contacts + rows.length })
        .eq("id", campaign.id);
      toast.success(`Added ${rows.length} contacts`);
      setCsvText("");
      load();
    }
    setAdding(false);
  };

  const handleRun = async (action: "start" | "pause" | "tick") => {
    setRunning(true);
    const { data, error } = await supabase.functions.invoke("outbound-campaign-runner", {
      body: { campaignId: campaign.id, action },
    });
    setRunning(false);
    if (error || data?.error) {
      toast.error(action, { description: error?.message || data?.error });
    } else {
      toast.success(action === "pause" ? "Paused" : `Dispatched ${data.dispatched ?? 0} call(s)`);
      load();
    }
  };

  const handleDelete = async () => {
    if (!confirm(`Delete campaign "${campaign.name}"?`)) return;
    await supabase.from("outbound_campaigns").delete().eq("id", campaign.id);
    onBack();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}>← Back</Button>
        <h3 className="font-display">{campaign.name}</h3>
        <Badge>{campaign.status}</Badge>
        <div className="ml-auto flex gap-2">
          {campaign.status !== "running" ? (
            <Button size="sm" onClick={() => handleRun("start")} disabled={running}>
              <Play className="w-4 h-4 mr-2" /> Start
            </Button>
          ) : (
            <Button size="sm" variant="outline" onClick={() => handleRun("pause")} disabled={running}>
              <Pause className="w-4 h-4 mr-2" /> Pause
            </Button>
          )}
          <Button size="sm" variant="outline" onClick={() => handleRun("tick")} disabled={running}>
            Dispatch next batch
          </Button>
          <Button size="sm" variant="ghost" onClick={handleDelete}>
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <StatCard label="Total" value={campaign.total_contacts} />
        <StatCard label="Completed" value={campaign.completed_calls} />
        <StatCard label="Successful" value={campaign.successful_calls} />
        <StatCard label="Failed" value={campaign.failed_calls} />
      </div>

      <div className="stat-card space-y-3">
        <h4 className="font-display font-semibold">Add contacts (CSV)</h4>
        <p className="text-xs text-muted-foreground">One per line: <code className="text-xs">+2348012345678, John Doe</code></p>
        <Textarea
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          rows={4}
          className="font-mono text-xs"
          placeholder="+2348012345678, John Doe&#10;+2348098765432, Jane Smith"
        />
        <Button size="sm" onClick={addContacts} disabled={adding}>
          {adding ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Upload className="w-4 h-4 mr-2" />}
          Add to campaign
        </Button>
      </div>

      <div className="stat-card overflow-hidden p-0">
        <div className="px-4 py-3 border-b border-border">
          <h4 className="font-display font-semibold text-sm">Recent contacts ({contacts.length})</h4>
        </div>
        {contacts.length === 0 ? (
          <p className="text-center text-sm text-muted-foreground py-8">No contacts yet</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/30">
                <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Phone</th>
                <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Name</th>
                <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Status</th>
                <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Attempts</th>
                <th className="text-left px-4 py-2 font-medium text-muted-foreground text-xs">Last attempt</th>
              </tr>
            </thead>
            <tbody>
              {contacts.map((c) => (
                <tr key={c.id} className="border-b border-border last:border-0">
                  <td className="px-4 py-2 font-mono text-xs">{c.phone_number}</td>
                  <td className="px-4 py-2">{c.display_name ?? "—"}</td>
                  <td className="px-4 py-2"><Badge variant="outline">{c.status}</Badge></td>
                  <td className="px-4 py-2 text-muted-foreground">{c.attempts}</td>
                  <td className="px-4 py-2 text-muted-foreground text-xs">
                    {c.last_attempt_at ? new Date(c.last_attempt_at).toLocaleString() : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat-card">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-2xl font-bold">{value}</p>
    </div>
  );
}
