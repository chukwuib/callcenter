import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { Trash2, Pencil, ArrowUp, ArrowDown } from "lucide-react";

type Skill = { id: string; name: string };
type Queue = { id: string; name: string };

type Rule = {
  id: string;
  name: string;
  description: string | null;
  priority: number;
  is_active: boolean;
  caller_dids: string[] | null;
  caller_number_pattern: string | null;
  time_start: string | null;
  time_end: string | null;
  days_of_week: number[] | null;
  required_skill_id: string | null;
  action_type: "sip" | "agent" | "queue" | "voicemail";
  sip_uri: string | null;
  queue_id: string | null;
  voicemail_message: string | null;
  fallback_to_queue_id: string | null;
};

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const emptyRule = (): Partial<Rule> => ({
  name: "",
  priority: 100,
  is_active: true,
  action_type: "sip",
  caller_dids: null,
  caller_number_pattern: null,
  time_start: null,
  time_end: null,
  days_of_week: null,
  required_skill_id: null,
  sip_uri: null,
  queue_id: null,
  voicemail_message: null,
  fallback_to_queue_id: null,
});

export default function RoutingRulesView() {
  const { toast } = useToast();
  const [rules, setRules] = useState<Rule[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [queues, setQueues] = useState<Queue[]>([]);
  const [editing, setEditing] = useState<Partial<Rule> | null>(null);

  const load = async () => {
    const [r, s, q] = await Promise.all([
      supabase.from("routing_rules").select("*").order("priority", { ascending: true }),
      supabase.from("skills").select("id, name").order("name"),
      supabase.from("call_queues").select("id, name").order("name"),
    ]);
    setRules((r.data || []) as Rule[]);
    setSkills((s.data || []) as Skill[]);
    setQueues((q.data || []) as Queue[]);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!editing?.name || !editing.action_type) {
      toast({ title: "Name and action are required", variant: "destructive" });
      return;
    }
    if (editing.action_type === "queue" && !editing.queue_id) {
      toast({ title: "Pick a queue for this rule", variant: "destructive" });
      return;
    }
    const payload = { ...editing } as Rule;
    const { error } = editing.id
      ? await supabase.from("routing_rules").update(payload).eq("id", editing.id)
      : await supabase.from("routing_rules").insert(payload);
    if (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
      return;
    }
    setEditing(null);
    await load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this rule?")) return;
    await supabase.from("routing_rules").delete().eq("id", id);
    await load();
  };

  const move = async (rule: Rule, dir: -1 | 1) => {
    const sorted = [...rules].sort((a, b) => a.priority - b.priority);
    const idx = sorted.findIndex((r) => r.id === rule.id);
    const swap = sorted[idx + dir];
    if (!swap) return;
    await Promise.all([
      supabase.from("routing_rules").update({ priority: swap.priority }).eq("id", rule.id),
      supabase.from("routing_rules").update({ priority: rule.priority }).eq("id", swap.id),
    ]);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          Inbound calls are evaluated against these rules in priority order. First match wins.
        </p>
        <Button size="sm" onClick={() => setEditing(emptyRule())}>+ New Rule</Button>
      </div>

      <div className="stat-card overflow-hidden p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              <th className="text-left px-4 py-3 font-medium text-muted-foreground w-20">Priority</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Name</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Conditions</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Action</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
              <th className="px-4 py-3 w-32"></th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r) => {
              const conds: string[] = [];
              if (r.caller_dids?.length) conds.push(`DID: ${r.caller_dids.join(", ")}`);
              if (r.caller_number_pattern) conds.push(`Caller: ${r.caller_number_pattern}`);
              if (r.time_start && r.time_end) conds.push(`${r.time_start}-${r.time_end} WAT`);
              if (r.days_of_week?.length) conds.push(r.days_of_week.map((d) => DAYS[d]).join("/"));
              if (r.required_skill_id) {
                const s = skills.find((x) => x.id === r.required_skill_id);
                if (s) conds.push(`Skill: ${s.name}`);
              }
              const actionLabel: Record<Rule["action_type"], string> = {
                sip: "Bridge to SIP",
                agent: "Forward to agent",
                queue: `Queue: ${queues.find((q) => q.id === r.queue_id)?.name || "?"}`,
                voicemail: "Voicemail",
              };
              return (
                <tr key={r.id} className="border-b border-border last:border-0 hover:bg-muted/20">
                  <td className="px-4 py-3 font-mono">{r.priority}</td>
                  <td className="px-4 py-3 font-medium">{r.name}</td>
                  <td className="px-4 py-3 text-muted-foreground text-xs">
                    {conds.length ? conds.join(" • ") : "Any call"}
                  </td>
                  <td className="px-4 py-3">
                    <span className="inline-flex px-2 py-0.5 rounded-full text-xs bg-primary/10 text-primary">
                      {actionLabel[r.action_type]}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span className={`inline-flex items-center gap-1 text-xs ${r.is_active ? "text-success" : "text-muted-foreground"}`}>
                      <span className={`w-1.5 h-1.5 rounded-full ${r.is_active ? "bg-success" : "bg-muted-foreground"}`} />
                      {r.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1 justify-end">
                      <button onClick={() => move(r, -1)} className="p-1 text-muted-foreground hover:text-foreground"><ArrowUp className="w-3.5 h-3.5" /></button>
                      <button onClick={() => move(r, 1)} className="p-1 text-muted-foreground hover:text-foreground"><ArrowDown className="w-3.5 h-3.5" /></button>
                      <button onClick={() => setEditing(r)} className="p-1 text-muted-foreground hover:text-foreground"><Pencil className="w-3.5 h-3.5" /></button>
                      <button onClick={() => remove(r.id)} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!rules.length && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground text-sm">
                No rules yet. The webhook will fall back to ElevenLabs SIP for all calls.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit rule" : "New routing rule"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <Label>Name</Label>
                  <Input value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                </div>
                <div>
                  <Label>Priority (lower = first)</Label>
                  <Input type="number" value={editing.priority ?? 100} onChange={(e) => setEditing({ ...editing, priority: parseInt(e.target.value) || 0 })} />
                </div>
                <div className="flex items-end gap-2">
                  <Switch checked={editing.is_active ?? true} onCheckedChange={(v) => setEditing({ ...editing, is_active: v })} />
                  <Label>Active</Label>
                </div>
              </div>

              <div className="border-t pt-4">
                <h4 className="text-sm font-semibold mb-3">Conditions (all optional)</h4>
                <div className="grid grid-cols-2 gap-3">
                  <div className="col-span-2">
                    <Label>Caller DIDs (comma-separated, matches destinationNumber)</Label>
                    <Input
                      value={(editing.caller_dids || []).join(", ")}
                      placeholder="+2342017001132, +2348012345678"
                      onChange={(e) => setEditing({
                        ...editing,
                        caller_dids: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) || null,
                      })}
                    />
                  </div>
                  <div className="col-span-2">
                    <Label>Caller number regex</Label>
                    <Input
                      value={editing.caller_number_pattern || ""}
                      placeholder="^\+234"
                      onChange={(e) => setEditing({ ...editing, caller_number_pattern: e.target.value || null })}
                    />
                  </div>
                  <div>
                    <Label>Time start (Africa/Lagos)</Label>
                    <Input type="time" value={editing.time_start || ""} onChange={(e) => setEditing({ ...editing, time_start: e.target.value || null })} />
                  </div>
                  <div>
                    <Label>Time end</Label>
                    <Input type="time" value={editing.time_end || ""} onChange={(e) => setEditing({ ...editing, time_end: e.target.value || null })} />
                  </div>
                  <div className="col-span-2">
                    <Label>Days of week</Label>
                    <div className="flex gap-1 mt-1">
                      {DAYS.map((d, i) => {
                        const on = editing.days_of_week?.includes(i);
                        return (
                          <button
                            key={d}
                            type="button"
                            onClick={() => {
                              const cur = new Set(editing.days_of_week || []);
                              if (on) cur.delete(i); else cur.add(i);
                              const arr = [...cur].sort();
                              setEditing({ ...editing, days_of_week: arr.length ? arr : null });
                            }}
                            className={`px-2.5 py-1 text-xs rounded ${on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}`}
                          >{d}</button>
                        );
                      })}
                    </div>
                  </div>
                  <div className="col-span-2">
                    <Label>Required skill</Label>
                    <Select value={editing.required_skill_id || "none"} onValueChange={(v) => setEditing({ ...editing, required_skill_id: v === "none" ? null : v })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">None</SelectItem>
                        {skills.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <div className="border-t pt-4">
                <h4 className="text-sm font-semibold mb-3">Action</h4>
                <div className="space-y-3">
                  <div>
                    <Label>Action type</Label>
                    <Select value={editing.action_type} onValueChange={(v) => setEditing({ ...editing, action_type: v as Rule["action_type"] })}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="sip">Bridge to ElevenLabs SIP</SelectItem>
                        <SelectItem value="agent">Forward to available agent</SelectItem>
                        <SelectItem value="queue">Queue (hold for agent)</SelectItem>
                        <SelectItem value="voicemail">Voicemail</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {editing.action_type === "sip" && (
                    <div>
                      <Label>SIP URI (optional - falls back to ELEVENLABS_SIP_URI secret)</Label>
                      <Input
                        value={editing.sip_uri || ""}
                        placeholder="sip:agent@sip.elevenlabs.io"
                        onChange={(e) => setEditing({ ...editing, sip_uri: e.target.value || null })}
                      />
                    </div>
                  )}

                  {editing.action_type === "agent" && (
                    <div>
                      <Label>Fallback queue if no agent free (optional)</Label>
                      <Select value={editing.fallback_to_queue_id || "none"} onValueChange={(v) => setEditing({ ...editing, fallback_to_queue_id: v === "none" ? null : v })}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">None (play "all busy" message)</SelectItem>
                          {queues.map((q) => <SelectItem key={q.id} value={q.id}>{q.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {editing.action_type === "queue" && (
                    <div>
                      <Label>Queue</Label>
                      <Select value={editing.queue_id || ""} onValueChange={(v) => setEditing({ ...editing, queue_id: v })}>
                        <SelectTrigger><SelectValue placeholder="Pick a queue" /></SelectTrigger>
                        <SelectContent>
                          {queues.map((q) => <SelectItem key={q.id} value={q.id}>{q.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {editing.action_type === "voicemail" && (
                    <div>
                      <Label>Voicemail message</Label>
                      <Textarea
                        value={editing.voicemail_message || ""}
                        placeholder="We are unable to take your call right now. Please leave a message after the tone."
                        onChange={(e) => setEditing({ ...editing, voicemail_message: e.target.value || null })}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button onClick={save}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
