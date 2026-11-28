import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FollowUpPicker } from "@/components/follow-up-picker";
import { cn } from "@/lib/utils";
import {
  TASK_KINDS, currentUserId, fetchProfiles, fmtDateTime, fromLocalInput, logActivity, presetDate, syncLeadNextStep, toLocalInput,
  type Task, type TaskKind,
} from "@/lib/crm";

export function TaskDialog({
  leadId, task, open, onOpenChange, defaultKind = "followup",
}: { leadId?: string | null; task?: Task | null; open: boolean; onOpenChange: (v: boolean) => void; defaultKind?: TaskKind }) {
  const { t } = useT();
  const qc = useQueryClient();
  const editing = !!task;
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [kind, setKind] = useState<TaskKind>(defaultKind);
  const [dueAt, setDueAt] = useState("");
  const [assignee, setAssignee] = useState("me");
  const [leadChoice, setLeadChoice] = useState("none");
  const [done, setDone] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setTitle(task?.title ?? ""); setDescription(task?.description ?? ""); setKind(task?.kind ?? defaultKind);
      setDueAt(task ? toLocalInput(task.due_at) : presetDate("tomorrow"));
      setAssignee(task?.assigned_to ?? "me"); setLeadChoice(leadId ?? task?.lead_id ?? "none");
      setDone(task?.status === "done");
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
      const fields = {
        lead_id: linkedLead,
        title: finalTitle,
        description: description.trim() || null,
        kind,
        due_at: due,
        assigned_to: assignee === "me" ? uid : assignee,
      };

      if (task) {
        const wasDone = task.status === "done";
        const { error } = await supabase
          .from("tasks")
          .update({
            ...fields,
            ...(done !== wasDone ? { status: done ? "done" : "open", completed_at: done ? new Date().toISOString() : null } : {}),
          })
          .eq("id", task.id);
        if (error) throw error;
        if (task.lead_id && task.lead_id !== linkedLead) await syncLeadNextStep(task.lead_id);
        if (linkedLead) await syncLeadNextStep(linkedLead);
        return;
      }

      const { error } = await supabase.from("tasks").insert({ ...fields, created_by: uid });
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

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("tasks").delete().eq("id", task!.id);
      if (error) throw error;
      if (task!.lead_id) await syncLeadNextStep(task!.lead_id);
    },
    onSuccess: () => {
      qc.invalidateQueries();
      toast.success(t("toast.deleted"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[92vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{editing ? t("task.edit") : t("fu.new")}</DialogTitle></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          {!leadId && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>{t("nav.leads")}</Label>
                {editing && leadChoice !== "none" && (
                  <Link to="/leads/$id" params={{ id: leadChoice }} className="text-xs text-primary hover:underline">
                    {t("common.view")}
                  </Link>
                )}
              </div>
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
          {editing && (
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={done} onCheckedChange={(v) => setDone(!!v)} />
              {t("task.done")}
            </label>
          )}
          <DialogFooter className="gap-2">
            {editing && (
              <Button
                type="button"
                variant="ghost"
                className="mr-auto text-red-700 dark:text-red-400 hover:text-red-700 dark:hover:text-red-400"
                disabled={remove.isPending}
                onClick={() => { if (window.confirm(t("task.delete_confirm"))) remove.mutate(); }}
              >
                <Trash2 /> {t("common.delete")}
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={save.isPending || !dueAt}>{t("common.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
