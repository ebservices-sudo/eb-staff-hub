import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  PRIORITIES, TASK_KINDS, currentUserId, fetchProfiles, logActivity,
  type LeadPriority, type TaskKind,
} from "@/lib/crm";

export function TaskDialog({
  leadId, open, onOpenChange, defaultKind = "task",
}: { leadId?: string | null; open: boolean; onOpenChange: (v: boolean) => void; defaultKind?: TaskKind }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<TaskKind>(defaultKind);
  const [priority, setPriority] = useState<LeadPriority>("medium");
  const [dueAt, setDueAt] = useState("");
  const [assignee, setAssignee] = useState("me");
  const [leadChoice, setLeadChoice] = useState(leadId ?? "none");

  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles });
  const { data: leads = [] } = useQuery({
    queryKey: ["leads-mini"],
    queryFn: async () => (await supabase.from("leads").select("id,name").order("name")).data ?? [],
    enabled: !leadId,
  });

  const save = useMutation({
    mutationFn: async () => {
      const uid = await currentUserId();
      const linkedLead = leadId ?? (leadChoice === "none" ? null : leadChoice);
      const { error } = await supabase.from("tasks").insert({
        lead_id: linkedLead,
        title,
        description: description || null,
        kind,
        priority,
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
        assigned_to: assignee === "me" ? uid : assignee,
        created_by: uid,
      });
      if (error) throw error;
      if (linkedLead) {
        await logActivity({
          leadId: linkedLead,
          kind: kind === "meeting" ? "meeting" : kind === "followup" ? "followup" : "task",
          action: "created",
          description: `${t(`tkind.${kind}`)}: ${title}${dueAt ? ` (${new Date(dueAt).toLocaleString()})` : ""}`,
        });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries();
      toast.success(t("toast.saved"));
      setTitle(""); setDescription(""); setDueAt("");
      onOpenChange(false);
    },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg glass-card border-white/10">
        <DialogHeader><DialogTitle>{t("task.new")}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">{t("task.title")}</Label>
            <Input required value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t("task.kind")}</Label>
              <Select value={kind} onValueChange={(v) => setKind(v as TaskKind)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TASK_KINDS.map((k) => <SelectItem key={k} value={k}>{t(`tkind.${k}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t("lead.priority")}</Label>
              <Select value={priority} onValueChange={(v) => setPriority(v as LeadPriority)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => <SelectItem key={p} value={p}>{t(`prio.${p}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t("task.due")}</Label>
              <Input type="datetime-local" value={dueAt} onChange={(e) => setDueAt(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t("task.assignee")}</Label>
              <Select value={assignee} onValueChange={setAssignee}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="me">—</SelectItem>
                  {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          </div>
          {!leadId && (
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">{t("deals.lead")}</Label>
              <Select value={leadChoice} onValueChange={setLeadChoice}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("common.none")}</SelectItem>
                  {leads.map((l) => <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">{t("leads.notes")}</Label>
            <Textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={save.isPending} className="brand-gradient text-white border-0">{t("common.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
