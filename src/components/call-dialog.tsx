import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { FollowUpPicker } from "@/components/follow-up-picker";
import { cn } from "@/lib/utils";
import {
  CALL_RESULTS, createFollowUp, currentUserId, fromLocalInput, logActivity, startOfDay, syncLeadNextStep, toLocalInput,
  type Call, type CallDirection, type CallResult, type LeadStage,
} from "@/lib/crm";

/** Keep the lead's "last contacted" in step with its most recent call. */
async function syncLeadLastContact(leadId: string) {
  const { data } = await supabase
    .from("calls").select("occurred_at").eq("lead_id", leadId).order("occurred_at", { ascending: false }).limit(1);
  await supabase.from("leads").update({ last_contacted_at: data?.[0]?.occurred_at ?? null }).eq("id", leadId);
}

export function CallDialog({
  leadId, leadName, leadStage, call, open, onOpenChange,
}: {
  leadId: string; leadName: string; leadStage?: LeadStage; call?: Call | null; open: boolean; onOpenChange: (v: boolean) => void;
}) {
  const { t } = useT();
  const qc = useQueryClient();
  const editing = !!call;
  const [direction, setDirection] = useState<CallDirection>("outgoing");
  const [result, setResult] = useState<CallResult>("connected");
  const [when, setWhen] = useState("");
  const [notes, setNotes] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [completeDue, setCompleteDue] = useState(true);
  const [markLost, setMarkLost] = useState(true);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDirection(call?.direction ?? "outgoing"); setResult(call?.result ?? "connected");
      setWhen(toLocalInput(call?.occurred_at ?? new Date()));
      setNotes(call?.notes ?? ""); setNextAction(call?.next_action ?? ""); setFollowUp(toLocalInput(call?.next_follow_up_at));
      setCompleteDue(true); setMarkLost(true);
    }
  }

  // Open follow-ups due by the end of today — logging a call usually takes care of them.
  const { data: dueTasks = [] } = useQuery({
    queryKey: ["lead-due-tasks", leadId],
    enabled: open && !editing,
    queryFn: async () => {
      const end = startOfDay();
      end.setDate(end.getDate() + 1);
      const { data } = await supabase
        .from("tasks").select("id,title").eq("lead_id", leadId).eq("status", "open").lt("due_at", end.toISOString());
      return data ?? [];
    },
  });

  const closesLead = result === "not_interested" || result === "wrong_number";

  const update = async (existing: Call) => {
    const occurredAt = fromLocalInput(when) ?? existing.occurred_at;
    const dueAt = fromLocalInput(followUp);
    const title = nextAction.trim() || t("call.default_title");
    const { error } = await supabase
      .from("calls")
      .update({
        direction,
        result,
        notes: notes.trim() || null,
        next_action: nextAction.trim() || null,
        next_follow_up_at: dueAt,
        occurred_at: occurredAt,
      })
      .eq("id", existing.id);
    if (error) throw error;

    // Carry follow-up changes over to the task this call created.
    if (existing.next_follow_up_at) {
      const { data: linked } = await supabase
        .from("tasks").select("id").eq("lead_id", leadId).eq("status", "open").eq("kind", "followup")
        .eq("due_at", existing.next_follow_up_at).limit(1);
      const taskId = linked?.[0]?.id;
      if (taskId) {
        if (dueAt) await supabase.from("tasks").update({ due_at: dueAt, title }).eq("id", taskId);
        else await supabase.from("tasks").delete().eq("id", taskId);
      } else if (dueAt && dueAt !== existing.next_follow_up_at) {
        await createFollowUp({ leadId, title, dueAt });
      }
    } else if (dueAt) {
      await createFollowUp({ leadId, title, dueAt });
    }

    await syncLeadLastContact(leadId);
    await syncLeadNextStep(leadId);
  };

  const create = async () => {
    const uid = await currentUserId();
    const occurredAt = fromLocalInput(when) ?? new Date().toISOString();
    const dueAt = fromLocalInput(followUp);
    const row = {
      lead_id: leadId,
      direction,
      result,
      notes: notes.trim() || null,
      next_action: nextAction.trim() || null,
      next_follow_up_at: dueAt,
      occurred_at: occurredAt,
      created_by: uid,
    };
    let { error } = await supabase.from("calls").insert(row);
    if (error && error.message.includes("next_action")) {
      // Database migration not applied yet — save without the new column.
      const { next_action: _omit, ...legacy } = row;
      ({ error } = await supabase.from("calls").insert(legacy));
    }
    if (error) throw error;

    if (completeDue && dueTasks.length) {
      await supabase
        .from("tasks")
        .update({ status: "done", completed_at: new Date().toISOString() })
        .in("id", dueTasks.map((d) => d.id));
    }

    const lost = closesLead && markLost && leadStage !== "lost";
    const stage: LeadStage | undefined = lost ? "lost" : leadStage === "new_lead" ? "contacted" : undefined;
    await supabase
      .from("leads")
      .update({
        last_contacted_at: occurredAt,
        ...(stage ? { stage, status: stage === "lost" ? "lost" : "contacted" } : {}),
        ...(lost ? { lost_reason: result === "not_interested" ? "not_interested" : "other" } : {}),
      })
      .eq("id", leadId);

    await logActivity({
      leadId, kind: "call", action: direction, occurredAt,
      description: `${t(`cres.${result}`)}${notes.trim() ? ` — ${notes.trim()}` : ""}`,
      meta: { result, direction },
    });
    if (stage && leadStage) {
      await logActivity({
        leadId, kind: "status_change", action: "stage",
        description: `${t(`lstage.${leadStage}`)} → ${t(`lstage.${stage}`)}`,
        meta: { from: leadStage, to: stage },
      });
    }

    if (dueAt) {
      await createFollowUp({ leadId, title: nextAction.trim() || t("call.default_title"), dueAt });
    } else {
      await syncLeadNextStep(leadId);
    }
  };

  const save = useMutation({
    mutationFn: () => (call ? update(call) : create()),
    onSuccess: () => {
      qc.invalidateQueries();
      toast.success(editing ? t("toast.saved") : t("call.saved"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("toast.error")),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("calls").delete().eq("id", call!.id);
      if (error) throw error;
      await syncLeadLastContact(leadId);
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
        <DialogHeader>
          <DialogTitle>{editing ? t("call.edit") : t("call.log")}</DialogTitle>
          <DialogDescription>{leadName}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <div className="space-y-1.5">
            <Label>{t("call.outcome")}</Label>
            <div className="flex flex-wrap gap-1.5">
              {CALL_RESULTS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setResult(r)}
                  className={cn(
                    "h-8 rounded-md border px-3 text-sm transition-colors",
                    result === r ? "border-primary bg-primary text-primary-foreground" : "bg-background hover:bg-muted",
                  )}
                >
                  {t(`cres.${r}`)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label>{t("call.when")}</Label>
              <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t("call.direction")}</Label>
              <div className="flex rounded-md border p-0.5">
                {(["outgoing", "incoming"] as const).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDirection(d)}
                    className={cn("h-7 flex-1 rounded text-sm", direction === d ? "bg-muted font-medium" : "text-muted-foreground")}
                  >
                    {t(`call.${d}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>{t("call.what_happened")}</Label>
            <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label>{t("call.next_action")}</Label>
            <Input value={nextAction} onChange={(e) => setNextAction(e.target.value)} placeholder={t("call.next_action_ph")} />
          </div>

          <div className="space-y-1.5">
            <Label>{t("call.followup_date")}</Label>
            <FollowUpPicker value={followUp} onChange={setFollowUp} />
          </div>

          {!editing && (dueTasks.length > 0 || closesLead) && (
            <div className="space-y-2 rounded-md bg-muted px-3 py-2.5 text-sm">
              {dueTasks.length > 0 && (
                <label className="flex items-center gap-2">
                  <Checkbox checked={completeDue} onCheckedChange={(v) => setCompleteDue(!!v)} />
                  {t("call.complete_due").replace("{n}", String(dueTasks.length))}
                </label>
              )}
              {closesLead && leadStage !== "lost" && (
                <label className="flex items-center gap-2">
                  <Checkbox checked={markLost} onCheckedChange={(v) => setMarkLost(!!v)} />
                  {t("call.mark_lost")}
                </label>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            {editing && (
              <Button
                type="button"
                variant="ghost"
                className="mr-auto text-red-700 dark:text-red-400 hover:text-red-700 dark:hover:text-red-400"
                disabled={remove.isPending}
                onClick={() => { if (window.confirm(t("call.delete_confirm"))) remove.mutate(); }}
              >
                <Trash2 /> {t("common.delete")}
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={save.isPending}>{editing ? t("common.save") : t("call.save")}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
