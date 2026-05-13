import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription,
} from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";

type Skill = { id: string; name: string };

export default function AgentSkillsDialog({
  agentEmail,
  agentName,
  open,
  onClose,
}: {
  agentEmail: string;
  agentName: string | null;
  open: boolean;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [skills, setSkills] = useState<Skill[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    (async () => {
      const [s, a] = await Promise.all([
        supabase.from("skills").select("id, name").order("name"),
        supabase.from("agent_skills").select("skill_id").eq("agent_email", agentEmail),
      ]);
      setSkills((s.data || []) as Skill[]);
      setSelected(new Set((a.data || []).map((r: any) => r.skill_id)));
    })();
  }, [open, agentEmail]);

  const toggle = (id: string) => {
    const next = new Set(selected);
    next.has(id) ? next.delete(id) : next.add(id);
    setSelected(next);
  };

  const save = async () => {
    setSaving(true);
    const { data: existing } = await supabase
      .from("agent_skills")
      .select("skill_id")
      .eq("agent_email", agentEmail);
    const current = new Set((existing || []).map((r: any) => r.skill_id));
    const toAdd = [...selected].filter((id) => !current.has(id));
    const toRemove = [...current].filter((id) => !selected.has(id));

    if (toAdd.length) {
      await supabase.from("agent_skills").insert(toAdd.map((skill_id) => ({ agent_email: agentEmail, skill_id })));
    }
    if (toRemove.length) {
      await supabase
        .from("agent_skills")
        .delete()
        .eq("agent_email", agentEmail)
        .in("skill_id", toRemove);
    }
    setSaving(false);
    toast({ title: "Skills updated" });
    onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Skills for {agentName || agentEmail}</DialogTitle>
          <DialogDescription>Routing rules and queues use these skills to pick eligible agents.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2 max-h-72 overflow-y-auto">
          {skills.length === 0 && (
            <p className="text-sm text-muted-foreground py-6 text-center">
              No skills defined yet. Create skills in the Skills tab first.
            </p>
          )}
          {skills.map((s) => (
            <label key={s.id} className="flex items-center gap-3 p-2 rounded hover:bg-muted/40 cursor-pointer">
              <Checkbox checked={selected.has(s.id)} onCheckedChange={() => toggle(s.id)} />
              <span className="text-sm">{s.name}</span>
            </label>
          ))}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
