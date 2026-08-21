import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import {
  ArrowLeft, Phone, PhoneIncoming, PhoneOutgoing, Pencil, StickyNote, CalendarClock,
  CheckCircle2, ListChecks, History, Mail, Globe, MapPin, Building2, User, AlertTriangle,
} from "lucide-react";
import { LeadFormDialog } from "@/components/lead-form-dialog";
import { CallDialog } from "@/components/call-dialog";
import { TaskDialog } from "@/components/task-dialog";
import {
  LEAD_STAGES, dueBucket, fetchProfiles, fmtCurrency, fmtDate, fmtDateTime, logActivity,
  priorityColor, profileName, stageColor,
  type Activity, type Call, type Lead, type LeadStage, type Task,
} from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/leads/$id")({
  head: () => ({
    meta: [
      { title: "Lead profile — EB Services CRM" },
      { name: "description", content: "Full lead profile with activity timeline, calls, tasks and next action." },
    ],
  }),
  component: LeadDetail,
});

function LeadDetail() {
  const { id } = Route.useParams();
  const { t, lang } = useT();
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [note, setNote] = useState("");
  const [nextAction, setNextAction] = useState("");
  const [nextAt, setNextAt] = useState("");

  const { data: lead } = useQuery({
    queryKey: ["lead", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*").eq("id", id).single();
      if (error) throw error;
      return data as Lead;
    },
  });
  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles });
  const { data: activities = [] } = useQuery({
    queryKey: ["lead-activities", id],
    queryFn: async () =>
      ((await supabase.from("activities").select("*").eq("lead_id", id).order("occurred_at", { ascending: false })).data ?? []) as Activity[],
  });
  const { data: calls = [] } = useQuery({
    queryKey: ["lead-calls", id],
    queryFn: async () =>
      ((await supabase.from("calls").select("*").eq("lead_id", id).order("occurred_at", { ascending: false })).data ?? []) as Call[],
  });
  const { data: tasks = [] } = useQuery({
    queryKey: ["lead-tasks", id],
    queryFn: async () =>
      ((await supabase.from("tasks").select("*").eq("lead_id", id).order("due_at", { ascending: true })).data ?? []) as Task[],
  });

  const addNote = useMutation({
    mutationFn: async () => {
      await logActivity({ leadId: id, kind: "note", action: "note", description: note });
    },
    onSuccess: () => { setNote(""); qc.invalidateQueries(); toast.success(t("toast.saved")); },
  });

  const setStage = useMutation({
    mutationFn: async (stage: LeadStage) => {
      const { error } = await supabase.from("leads").update({ stage }).eq("id", id);
      if (error) throw error;
      await logActivity({ leadId: id, kind: "status_change", action: "stage", description: `${lead?.stage} → ${stage}` });
    },
    onSuccess: () => { qc.invalidateQueries(); toast.success(t("toast.saved")); },
  });

  const saveNextAction = useMutation({
    mutationFn: async () => {
      const at = nextAt ? new Date(nextAt).toISOString() : null;
      const { error } = await supabase.from("leads").update({ next_action: nextAction, next_action_at: at }).eq("id", id);
      if (error) throw error;
      await logActivity({ leadId: id, kind: "followup", action: "next_action", description: `${t("lead.next_action")}: ${nextAction}` });
    },
    onSuccess: () => { setNextAction(""); setNextAt(""); qc.invalidateQueries(); toast.success(t("toast.saved")); },
  });

  const completeTask = useMutation({
    mutationFn: async (task: Task) => {
      const { error } = await supabase.from("tasks")
        .update({ status: "done", completed_at: new Date().toISOString() }).eq("id", task.id);
      if (error) throw error;
      await logActivity({ leadId: id, kind: "task", action: "completed", description: `${t("task.done")}: ${task.title}` });
    },
    onSuccess: () => { qc.invalidateQueries(); toast.success(t("toast.saved")); },
  });

  if (!lead) return <div className="text-muted-foreground">{t("common.loading")}</div>;

  const bucket = dueBucket(lead.next_action_at);

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto">
      <Link to="/leads" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> {t("common.back")}
      </Link>

      <div className="glass-card p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-3xl font-semibold tracking-tight">{lead.name}</h1>
            <div className="mt-2 flex items-center gap-2 flex-wrap text-xs">
              <span className={`px-2.5 py-1 rounded-full border ${stageColor[lead.stage]}`}>{t(`lstage.${lead.stage}`)}</span>
              <span className={`px-2.5 py-1 rounded-full border ${priorityColor[lead.priority]}`}>{t(`prio.${lead.priority}`)}</span>
              <span className="px-2.5 py-1 rounded-full border border-white/10 bg-white/5 text-muted-foreground">
                {t("lead.score")}: {lead.score ?? 0}
              </span>
              {(lead.tags ?? []).map((tag) => (
                <span key={tag} className="px-2.5 py-1 rounded-full border border-accent/30 bg-accent/10 text-accent">#{tag}</span>
              ))}
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button variant="ghost" className="border border-white/10 rounded-2xl" onClick={() => setCallOpen(true)}>
              <Phone className="h-4 w-4 mr-1" /> {t("call.log")}
            </Button>
            <Button variant="ghost" className="border border-white/10 rounded-2xl" onClick={() => setTaskOpen(true)}>
              <ListChecks className="h-4 w-4 mr-1" /> {t("task.new")}
            </Button>
            <Button className="brand-gradient text-white border-0" onClick={() => setEdit(true)}>
              <Pencil className="h-4 w-4 mr-1" /> {t("common.edit")}
            </Button>
          </div>
        </div>

        <div className={`rounded-2xl p-4 border ${bucket === "overdue" ? "border-rose-500/40 bg-rose-500/10" : "border-primary/30 bg-primary/10"}`}>
          <div className="flex items-center gap-2 text-xs uppercase tracking-wider text-muted-foreground">
            {bucket === "overdue" ? <AlertTriangle className="h-4 w-4 text-rose-300" /> : <CalendarClock className="h-4 w-4 text-primary" />}
            {t("lead.next_action")}
          </div>
          {lead.next_action ? (
            <div className="mt-1">
              <div className="text-lg font-medium">{lead.next_action}</div>
              <div className="text-sm text-muted-foreground">{fmtDateTime(lead.next_action_at)}</div>
            </div>
          ) : (
            <div className="mt-1 text-sm text-amber-300">{t("lead.no_next_action")}</div>
          )}
          <div className="mt-3 flex gap-2 flex-wrap">
            <Input className="flex-1 min-w-[200px] bg-white/5 border-white/10 rounded-xl"
              placeholder={t("lead.set_next_action")} value={nextAction} onChange={(e) => setNextAction(e.target.value)} />
            <Input type="datetime-local" className="w-[220px] bg-white/5 border-white/10 rounded-xl"
              value={nextAt} onChange={(e) => setNextAt(e.target.value)} />
            <Button disabled={!nextAction || saveNextAction.isPending} onClick={() => saveNextAction.mutate()}
              className="brand-gradient text-white border-0">{t("common.save")}</Button>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <Info icon={<User className="h-4 w-4" />} label={t("lead.contact_person")} value={lead.contact_person} />
          <Info icon={<Phone className="h-4 w-4" />} label={t("leads.phone")} value={lead.phone} />
          <Info icon={<Mail className="h-4 w-4" />} label={t("leads.email")} value={lead.email} />
          <Info icon={<Globe className="h-4 w-4" />} label={t("lead.website")} value={lead.website} />
          <Info icon={<Building2 className="h-4 w-4" />} label={t("leads.clinic")} value={lead.clinic} />
          <Info icon={<Building2 className="h-4 w-4" />} label={t("lead.industry")} value={lead.industry} />
          <Info icon={<MapPin className="h-4 w-4" />} label={t("lead.address")} value={lead.address} />
          <Info icon={<User className="h-4 w-4" />} label={t("lead.assigned")} value={profileName(profiles, lead.assigned_to)} />
          <Info label={t("leads.source")} value={t(`source.${lead.source}`)} />
          <Info label={t("lead.deal_value")} value={fmtCurrency(Number(lead.deal_value), lang)} />
          <Info label={t("lead.last_contact")} value={fmtDateTime(lead.last_contacted_at)} />
          <Info label={t("leads.created")} value={fmtDate(lead.created_at)} />
          {lead.stage === "lost" && <Info label={t("lead.lost_reason")} value={lead.lost_reason} />}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-xs text-muted-foreground uppercase tracking-wider">{t("lead.stage")}</span>
          <Select value={lead.stage} onValueChange={(v) => setStage.mutate(v as LeadStage)}>
            <SelectTrigger className="w-[200px] bg-white/5 border-white/10 rounded-2xl"><SelectValue /></SelectTrigger>
            <SelectContent>
              {LEAD_STAGES.map((s) => <SelectItem key={s} value={s}>{t(`lstage.${s}`)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {lead.notes && <p className="text-sm text-muted-foreground whitespace-pre-wrap">{lead.notes}</p>}
      </div>

      <Tabs defaultValue="timeline">
        <TabsList className="bg-white/5 border border-white/10 rounded-2xl">
          <TabsTrigger value="timeline">{t("lead.timeline")}</TabsTrigger>
          <TabsTrigger value="calls">{t("team.calls")}</TabsTrigger>
          <TabsTrigger value="tasks">{t("nav.followups")}</TabsTrigger>
        </TabsList>

        <TabsContent value="timeline" className="mt-4 space-y-4">
          <div className="glass-card p-4 flex gap-2 items-start">
            <StickyNote className="h-4 w-4 mt-3 text-muted-foreground" />
            <Textarea rows={2} className="flex-1 bg-white/5 border-white/10 rounded-xl"
              placeholder={t("note.placeholder")} value={note} onChange={(e) => setNote(e.target.value)} />
            <Button disabled={!note.trim() || addNote.isPending} onClick={() => addNote.mutate()}
              className="brand-gradient text-white border-0">{t("note.add")}</Button>
          </div>
          <div className="glass-card p-6">
            {activities.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("dash.no_activity")}</p>
            ) : (
              <ol className="relative border-l border-white/10 ml-3 space-y-6">
                {activities.map((a) => (
                  <li key={a.id} className="pl-6">
                    <span className="absolute -left-[9px] h-4 w-4 rounded-full brand-gradient" />
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs px-2 py-0.5 rounded-full border border-white/10 bg-white/5 text-muted-foreground">
                        {t(`act.${a.kind}`)}
                      </span>
                      <span className="text-xs text-muted-foreground">{fmtDateTime(a.occurred_at)}</span>
                      <span className="text-xs text-muted-foreground">· {profileName(profiles, a.actor_id)}</span>
                    </div>
                    <div className="text-sm mt-1">{a.description || a.action}</div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </TabsContent>

        <TabsContent value="calls" className="mt-4">
          <div className="glass-card p-6">
            {calls.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("fu.none")}</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {calls.map((c) => (
                  <li key={c.id} className="py-3 flex items-start gap-3">
                    {c.direction === "incoming"
                      ? <PhoneIncoming className="h-4 w-4 mt-1 text-accent" />
                      : <PhoneOutgoing className="h-4 w-4 mt-1 text-primary" />}
                    <div className="flex-1 min-w-0">
                      <div className="text-sm">
                        {t(`call.${c.direction}`)} · {t(`cres.${c.result}`)} · {c.duration_minutes}m
                      </div>
                      {c.notes && <div className="text-sm text-muted-foreground">{c.notes}</div>}
                      <div className="text-xs text-muted-foreground">
                        {fmtDateTime(c.occurred_at)} · {profileName(profiles, c.created_by)}
                        {c.next_follow_up_at ? ` · ${t("call.next_follow_up")}: ${fmtDateTime(c.next_follow_up_at)}` : ""}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>

        <TabsContent value="tasks" className="mt-4">
          <div className="glass-card p-6">
            {tasks.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("fu.none")}</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {tasks.map((task) => (
                  <li key={task.id} className="py-3 flex items-center gap-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${priorityColor[task.priority]}`}>
                      {t(`tkind.${task.kind}`)}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className={`text-sm ${task.status === "done" ? "line-through text-muted-foreground" : ""}`}>{task.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {fmtDateTime(task.due_at)} · {profileName(profiles, task.assigned_to)}
                      </div>
                    </div>
                    {task.status === "open" && (
                      <button className="text-muted-foreground hover:text-emerald-300" onClick={() => completeTask.mutate(task)}>
                        <CheckCircle2 className="h-5 w-5" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <div className="text-xs text-muted-foreground flex items-center gap-2">
        <History className="h-3 w-3" /> {activities.filter((a) => a.kind === "edit").length} edits recorded
      </div>

      <LeadFormDialog lead={lead} open={edit} onOpenChange={setEdit} />
      <CallDialog leadId={lead.id} leadName={lead.name} open={callOpen} onOpenChange={setCallOpen} />
      <TaskDialog leadId={lead.id} open={taskOpen} onOpenChange={setTaskOpen} />
    </div>
  );
}

function Info({ icon, label, value }: { icon?: React.ReactNode; label: string; value?: string | null }) {
  return (
    <div className="rounded-2xl border border-white/5 bg-white/5 p-3">
      <div className="text-xs text-muted-foreground flex items-center gap-1.5">{icon}{label}</div>
      <div className="mt-0.5 truncate">{value || "—"}</div>
    </div>
  );
}
