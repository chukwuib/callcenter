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
import { Trash2, Pencil } from "lucide-react";

type Skill = { id: string; name: string };
type Queue = {
  id: string;
  name: string;
  description: string | null;
  hold_music_url: string | null;
  hold_message: string;
  max_wait_seconds: number;
  required_skill_id: string | null;
  is_active: boolean;
};

export default function QueuesView() {
  const { toast } = useToast();
  const [queues, setQueues] = useState<Queue[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [waiting, setWaiting] = useState<Record<string, number>>({});
  const [editing, setEditing] = useState<Partial<Queue> | null>(null);

  const load = async () => {
    const [q, s, w] = await Promise.all([
      supabase.from("call_queues").select("*").order("name"),
      supabase.from("skills").select("id, name").order("name"),
      supabase.from("queued_calls").select("queue_id").eq("status", "waiting"),
    ]);
    setQueues((q.data || []) as Queue[]);
    setSkills((s.data || []) as Skill[]);
    const counts: Record<string, number> = {};
    (w.data || []).forEach((row: any) => { counts[row.queue_id] = (counts[row.queue_id] || 0) + 1; });
    setWaiting(counts);
  };

  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!editing?.name?.trim()) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }
    const payload = {
      name: editing.name,
      description: editing.description || null,
      hold_music_url: editing.hold_music_url || null,
      hold_message: editing.hold_message || "Please hold, an agent will be with you shortly.",
      max_wait_seconds: editing.max_wait_seconds ?? 300,
      required_skill_id: editing.required_skill_id || null,
      is_active: editing.is_active ?? true,
    };
    const { error } = editing.id
      ? await supabase.from("call_queues").update(payload).eq("id", editing.id)
      : await supabase.from("call_queues").insert(payload);
    if (error) {
      toast({ title: "Save failed", description: error.message, variant: "destructive" });
      return;
    }
    setEditing(null);
    await load();
  };

  const remove = async (id: string) => {
    if (!confirm("Delete this queue?")) return;
    await supabase.from("call_queues").delete().eq("id", id);
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <p className="text-muted-foreground text-sm">
          Routing rules can drop calls into a queue. The queue runner matches waiting callers to skilled agents every 30s.
        </p>
        <Button size="sm" onClick={() => setEditing({ name: "", max_wait_seconds: 300, is_active: true, hold_message: "Please hold, an agent will be with you shortly." })}>
          + New Queue
        </Button>
      </div>

      <div className="stat-card overflow-hidden p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Name</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Required skill</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Max wait</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Waiting now</th>
              <th className="text-left px-4 py-3 font-medium text-muted-foreground">Status</th>
              <th className="px-4 py-3 w-24"></th>
            </tr>
          </thead>
          <tbody>
            {queues.map((q) => (
              <tr key={q.id} className="border-b border-border last:border-0 hover:bg-muted/20">
                <td className="px-4 py-3 font-medium">{q.name}</td>
                <td className="px-4 py-3 text-muted-foreground">{skills.find((s) => s.id === q.required_skill_id)?.name || "Any"}</td>
                <td className="px-4 py-3 text-muted-foreground">{q.max_wait_seconds}s</td>
                <td className="px-4 py-3 font-mono">{waiting[q.id] || 0}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 text-xs ${q.is_active ? "text-success" : "text-muted-foreground"}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${q.is_active ? "bg-success" : "bg-muted-foreground"}`} />
                    {q.is_active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1 justify-end">
                    <button onClick={() => setEditing(q)} className="p-1 text-muted-foreground hover:text-foreground"><Pencil className="w-3.5 h-3.5" /></button>
                    <button onClick={() => remove(q.id)} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </td>
              </tr>
            ))}
            {!queues.length && (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-muted-foreground text-sm">No queues yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "Edit queue" : "New queue"}</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3">
              <div>
                <Label>Name</Label>
                <Input value={editing.name || ""} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </div>
              <div>
                <Label>Description</Label>
                <Textarea value={editing.description || ""} onChange={(e) => setEditing({ ...editing, description: e.target.value })} />
              </div>
              <div>
                <Label>Required skill</Label>
                <Select value={editing.required_skill_id || "none"} onValueChange={(v) => setEditing({ ...editing, required_skill_id: v === "none" ? null : v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Any agent</SelectItem>
                    {skills.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Max wait (seconds)</Label>
                  <Input type="number" value={editing.max_wait_seconds ?? 300} onChange={(e) => setEditing({ ...editing, max_wait_seconds: parseInt(e.target.value) || 0 })} />
                </div>
                <div className="flex items-end gap-2">
                  <Switch checked={editing.is_active ?? true} onCheckedChange={(v) => setEditing({ ...editing, is_active: v })} />
                  <Label>Active</Label>
                </div>
              </div>
              <div>
                <Label>Hold music URL (optional)</Label>
                <Input value={editing.hold_music_url || ""} placeholder="https://example.com/hold.mp3" onChange={(e) => setEditing({ ...editing, hold_music_url: e.target.value || null })} />
              </div>
              <div>
                <Label>Hold message (used if no music URL)</Label>
                <Textarea value={editing.hold_message || ""} onChange={(e) => setEditing({ ...editing, hold_message: e.target.value })} />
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
