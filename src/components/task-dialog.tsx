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
import { FollowUpPicker } from "@/components/follow-up-picker";
import { cn } from "@/lib/utils";
import {
  TASK_KINDS, currentUserId, fetchProfiles, fmtDateTime, fromLocalInput, logActivity, presetDate, syncLeadNextStep,
  type TaskKind,
} from "@/lib/crm";

export function TaskDialog({
  leadId, open, onOpenChange, defaultKind = "followup",
}: { leadId?: string | null; open: boolean; onOpenChange: (v: boolean) => void; defaultKind?: TaskKind }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<TaskKind>(defaultKind);
  const [dueAt, setDueAt] = useState("");
  const [assignee, setAssignee] = useState("me");
  const [leadChoice, setLeadChoice] = useState("none");
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTitle(""); setDescription(""); setKind(defaultKind); setDueAt(presetDate("tomorrow"));
      setAssignee("me"); setLeadChoice(leadId ?? "none");
    }
  }

  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles, enabled: open });
  const { data: leads = [] } = useQuery({
    queryKey: ["leads-mini"],
    queryFn: async () => (await supabase.from("leads").select("id,name").order("name")).data ?? [],
    enabled: open && !leadId,
  });

  const save = useMutation({
    mutationFn: async () => {
      const uid = await currentUserId();
      const linkedLead = leadId ?? (leadChoice === "none" ? null : leadChoice);
      const finalTitle = title.trim() || t(kind === "followup" ? "call.default_title" : `tkind.${kind}`);
      const due = fromLocalInput(dueAt);
      const { error } = await supabase.from("tasks").insert({
        lead_id: linkedLead,
        title: finalTitle,
        description: description.trim() || null,
        kind,
        due_at: due,
        assigned_to: assignee === "me" ? uid : assignee,
        created_by: uid,
      });
      if (error) throw error;
      if (linkedLead) {
        await logActivity({
          leadId: linkedLead,
          kind: kind === "meeting" ? "meeting" : kind === "followup" ? "followup" : "task",
          action: "created",
          description: `${finalTitle} (${fmtDateTime(due)})`,
        });
        await syncLeadNextStep(linkedLead);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries();
      toast.success(t("toast.saved"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader><DialogTitle>{t("fu.new")}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          {!leadId && (
            <div className="space-y-1.5">
              <Label>{t("nav.leads")}</Label>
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
            <Label>{t("task.what")}</Label>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("call.default_title")} />
          </div>
          <div className="space-y-1.5">
            <Label>{t("task.due")}</Label>
            <FollowUpPicker value={dueAt} onChange={setDueAt} allowNone={false} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t("task.kind")}</Label>
              <div className="flex rounded-md border p-0.5">
                {TASK_KINDS.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setKind(k)}
                    className={cn("h-7 flex-1 rounded text-sm", kind === k ? "bg-muted font-medium" : "text-muted-foreground")}
                  >
                    {t(`tkind.${k}`)}
                  </button>
                ))}
              </div>
            </div>
            {profiles.length > 1 && (
              <div className="space-y-1.5">
                <Label>{t("task.assignee")}</Label>
                <Select value={assignee} onValueChange={setAssignee}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="me">{t("task.me")}</SelectItem>
                    {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <div className="space-y-1.5">
            <Label>{t("biz.notes")}</Label>
            <Textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={save.isPending || !dueAt}>{t("common.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
