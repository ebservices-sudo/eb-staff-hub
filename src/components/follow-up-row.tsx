import { useState } from "react";
import { fmtDayShort, fmtTime } from "@/lib/format";
import { displayPhone } from "@/lib/phone";
import { ContactButtons } from "@/components/contact-buttons";
import { Link } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { CalendarClock, Check, Pencil, Phone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CallDialog } from "@/components/call-dialog";
import { TaskDialog } from "@/components/task-dialog";
import { FollowUpPicker } from "@/components/follow-up-picker";
import { cn } from "@/lib/utils";
import {
  dueBucket, fromLocalInput, logActivity, presetDate, profileName, syncLeadNextStep, telHref,
  type LeadStage, type Profile, type Task,
} from "@/lib/crm";

export type FollowUpTask = Task & {
  leads: { id: string; name: string; phone: string | null; contact_person: string | null; stage: LeadStage } | null;
};

export const FOLLOW_UP_SELECT = "*, leads(id,name,phone,contact_person,stage)";

export function FollowUpRow({
  task, profiles, showAssignee,
}: { task: FollowUpTask; profiles: Profile[]; showAssignee?: boolean }) {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const [callOpen, setCallOpen] = useState(false);
  const [resOpen, setResOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [when, setWhen] = useState("");
  const done = task.status === "done";
  const bucket = done ? "none" : dueBucket(task.due_at);

  const complete = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("tasks")
        .update({ status: "done", completed_at: new Date().toISOString() })
        .eq("id", task.id);
      if (error) throw error;
      if (task.lead_id) {
        await logActivity({ leadId: task.lead_id, kind: "followup", action: "completed", description: task.title });
        await syncLeadNextStep(task.lead_id);
      }
    },
    onSuccess: () => { qc.invalidateQueries(); toast.success(t("fu.marked_done")); },
    onError: () => toast.error(t("toast.error")),
  });

  const reschedule = useMutation({
    mutationFn: async (value: string) => {
      const due = fromLocalInput(value);
      const { error } = await supabase.from("tasks").update({ due_at: due }).eq("id", task.id);
      if (error) throw error;
      if (task.lead_id) await syncLeadNextStep(task.lead_id);
    },
    onSuccess: () => { qc.invalidateQueries(); setResOpen(false); toast.success(t("fu.rescheduled")); },
    onError: () => toast.error(t("toast.error")),
  });

  const time = (v: string) => fmtTime(v);
  const day = (v: string) => fmtDayShort(v, lang);
  let dueLabel = "—";
  if (done && task.completed_at) dueLabel = `${day(task.completed_at)}, ${time(task.completed_at)}`;
  else if (task.due_at) dueLabel = bucket === "today" ? `${t("fu.preset.today")}, ${time(task.due_at)}` : `${day(task.due_at)}, ${time(task.due_at)}`;

  const lead = task.leads;

  return (
    <li className="px-4 py-3 hover:bg-muted/40">
      <div className="flex items-start gap-3 sm:items-center sm:gap-4">
        <button
          type="button"
          title={t("task.complete")}
          aria-label={t("task.complete")}
          disabled={done || complete.isPending}
          onClick={() => complete.mutate()}
          className={cn(
            "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border sm:mt-0",
            done ? "border-emerald-600 bg-emerald-600 text-white" : "border-muted-foreground/40 hover:border-emerald-600 hover:text-emerald-600",
          )}
        >
          <Check className={cn("h-3.5 w-3.5", !done && "opacity-0 hover:opacity-100")} />
        </button>

        <div className="min-w-0 flex-1 sm:flex sm:items-center sm:gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2">
              {lead ? (
                <Link to="/leads/$id" params={{ id: lead.id }} className="font-medium hover:underline">
                  {lead.name}
                </Link>
              ) : (
                <span className="font-medium">{task.title}</span>
              )}
              {lead && <span className={cn("text-sm", done ? "text-muted-foreground line-through" : "text-foreground/80")}>{task.title}</span>}
            </div>
            <div className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-muted-foreground">
              {lead?.contact_person && <span>{lead.contact_person}</span>}
              {lead?.phone && (
                <a href={telHref(lead.phone)} className="tabular-nums hover:text-foreground">{displayPhone(lead.phone)}</a>
              )}
              {showAssignee && <span>{profileName(profiles, task.assigned_to)}</span>}
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2 sm:mt-0">
            <div className={cn("mr-1 text-sm tabular-nums", bucket === "overdue" ? "font-medium text-destructive" : "text-muted-foreground")}>
              {bucket === "overdue" && <span className="mr-1.5 rounded bg-destructive/10 px-1.5 py-0.5 text-xs text-destructive">{t("fu.overdue_badge")}</span>}
              {dueLabel}
            </div>

            {!done && (
              <>
                {lead && <ContactButtons phone={lead.phone} size="sm" />}
                {lead && (
                  <Button size="sm" variant="outline" onClick={() => setCallOpen(true)}>
                    <Phone /> <span className="hidden sm:inline">{t("fu.log_call")}</span><span className="sm:hidden">{t("call.log_short")}</span>
                  </Button>
                )}
                <Popover open={resOpen} onOpenChange={(v) => { setResOpen(v); if (v) setWhen(presetDate("tomorrow")); }}>
                  <PopoverTrigger asChild>
                    <Button size="sm" variant="ghost" title={t("fu.reschedule")}>
                      <CalendarClock /> <span className="hidden sm:inline">{t("fu.reschedule")}</span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent align="end" className="w-80 space-y-3">
                    <div className="text-sm font-medium">{t("fu.reschedule")}</div>
                    <FollowUpPicker value={when} onChange={setWhen} allowNone={false} />
                    <Button size="sm" className="w-full" disabled={!when || reschedule.isPending} onClick={() => reschedule.mutate(when)}>
                      {t("common.save")}
                    </Button>
                  </PopoverContent>
                </Popover>
              </>
            )}
          </div>
        </div>

        <Button size="sm" variant="ghost" title={t("task.edit")} aria-label={t("task.edit")} onClick={() => setEditOpen(true)} className="shrink-0">
          <Pencil />
        </Button>
      </div>
      <TaskDialog task={task} open={editOpen} onOpenChange={setEditOpen} />

      {lead && (
        <CallDialog leadId={lead.id} leadName={lead.name} leadStage={lead.stage} open={callOpen} onOpenChange={setCallOpen} />
      )}
    </li>
  );
}
