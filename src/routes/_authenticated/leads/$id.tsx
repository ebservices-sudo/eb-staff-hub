import { createFileRoute, Link } from "@tanstack/react-router";
import { FEATURES } from "@/lib/features";
import { LeadScorePanel } from "@/components/lead-score-panel";
import { ScoreBadge } from "@/components/score-badge";
import type { LeadLite } from "@/lib/lead-intel";
import { displayPhone } from "@/lib/phone";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  ArrowLeft, CalendarPlus, CheckCircle2, CircleDot, MessageCircle, Pencil, Phone, PhoneIncoming,
  PhoneOutgoing, Receipt, StickyNote,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LeadFormDialog } from "@/components/lead-form-dialog";
import { CallDialog } from "@/components/call-dialog";
import { TaskDialog } from "@/components/task-dialog";
import { FOLLOW_UP_SELECT, FollowUpRow, type FollowUpTask } from "@/components/follow-up-row";
import { cn } from "@/lib/utils";
import {
  LEAD_STAGES, dueBucket, fetchProfiles, fmtCurrency, fmtDate, fmtDateTime, logActivity, profileName, stageColor,
  telHref, whatsappHref, type Activity, type Call, type Lead, type LeadStage,
} from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/leads/$id")({
  head: () => ({
    meta: [
      { title: "Lead — EB Services CRM" },
      { name: "description", content: "Lead profile with calls, follow-ups and full interaction history." },
    ],
  }),
  component: LeadDetail,
});

type HistoryFilter = "all" | "calls" | "followups" | "notes";
type HistoryItem = { id: string; at: string; type: "call" | "followup" | "note" | "status"; node: ReactNode };

function LeadDetail() {
  const { id } = Route.useParams();
  const { t, lang } = useT();
  const qc = useQueryClient();
  const [edit, setEdit] = useState(false);
  const [callOpen, setCallOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [callEdit, setCallEdit] = useState<Call | null>(null);
  const [taskEdit, setTaskEdit] = useState<FollowUpTask | null>(null);
  const [note, setNote] = useState("");
  const [filter, setFilter] = useState<HistoryFilter>("all");

  // Arriving from "Log call" (Ctrl+K → C) opens the call form straight away.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("call") === "1") {
      setCallOpen(true);
      params.delete("call");
      const qs = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (qs ? `?${qs}` : ""));
    }
  }, [id]);

  const { data: lead, isError } = useQuery({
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
      ((await supabase.from("tasks").select(FOLLOW_UP_SELECT).eq("lead_id", id).order("due_at", { ascending: true })).data ?? []) as FollowUpTask[],
  });

  const addNote = useMutation({
    mutationFn: async () => {
      await logActivity({ leadId: id, kind: "note", action: "note", description: note.trim() });
    },
    onSuccess: () => { setNote(""); qc.invalidateQueries(); toast.success(t("toast.saved")); },
    onError: () => toast.error(t("toast.error")),
  });

  const setStage = useMutation({
    mutationFn: async (stage: LeadStage) => {
      const status = stage === "won" ? "qualified" : stage === "lost" ? "lost" : stage === "new_lead" ? "new" : "contacted";
      const { error } = await supabase.from("leads").update({ stage, status }).eq("id", id);
      if (error) throw error;
      await logActivity({
        leadId: id, kind: "status_change", action: "stage",
        description: `${t(`lstage.${lead!.stage}`)} → ${t(`lstage.${stage}`)}`,
        meta: { from: lead!.stage, to: stage },
      });
    },
    onSuccess: () => { qc.invalidateQueries(); toast.success(t("toast.saved")); },
    onError: () => toast.error(t("toast.error")),
  });

  const openTasks = tasks.filter((x) => x.status === "open");

  const history = useMemo<HistoryItem[]>(() => {
    const who = (uid?: string | null) => profileName(profiles, uid);
    const items: HistoryItem[] = [];

    for (const c of calls) {
      items.push({
        id: `call-${c.id}`, at: c.occurred_at, type: "call",
        node: (
          <Entry
            icon={c.direction === "incoming" ? <PhoneIncoming /> : <PhoneOutgoing />}
            title={<>{t("hist.call")} · <span className="font-normal">{t(`cres.${c.result}`)}</span></>}
            meta={`${fmtDateTime(c.occurred_at)} · ${who(c.created_by)}${c.direction === "incoming" ? ` · ${t("call.incoming")}` : ""}`}
            editLabel={t("call.edit")}
            onEdit={() => { setCallEdit(c); setCallOpen(true); }}
          >
            {c.notes && <p className="whitespace-pre-wrap">{c.notes}</p>}
            {(c.next_action || c.next_follow_up_at) && (
              <p className="mt-1 text-muted-foreground">
                {t("hist.next")}: {c.next_action || t("call.default_title")}
                {c.next_follow_up_at ? ` · ${fmtDateTime(c.next_follow_up_at)}` : ""}
              </p>
            )}
          </Entry>
        ),
      });
    }

    for (const task of tasks) {
      const overdue = task.status === "open" && dueBucket(task.due_at) === "overdue";
      items.push({
        id: `task-${task.id}`, at: task.created_at, type: "followup",
        node: (
          <Entry
            icon={task.status === "done" ? <CheckCircle2 className="text-emerald-700 dark:text-emerald-400" /> : <CalendarPlus />}
            title={<>{t("hist.followup")} · <span className="font-normal">{task.title}</span></>}
            meta={`${fmtDateTime(task.created_at)} · ${who(task.created_by)}`}
            editLabel={t("task.edit")}
            onEdit={() => { setTaskEdit(task); setTaskOpen(true); }}
          >
            <p className={cn(overdue ? "text-red-700 dark:text-red-400" : "text-muted-foreground")}>
              {t("task.due")}: {fmtDateTime(task.due_at)} ·{" "}
              {task.status === "done"
                ? `${t("fu.status.done")} ${fmtDateTime(task.completed_at)}`
                : overdue ? t("fu.overdue_badge") : t("fu.status.open")}
            </p>
            {task.description && <p className="mt-1 whitespace-pre-wrap">{task.description}</p>}
          </Entry>
        ),
      });
    }

    for (const a of activities) {
      if (a.kind !== "note" && a.kind !== "status_change") continue;
      items.push({
        id: `act-${a.id}`, at: a.occurred_at, type: a.kind === "note" ? "note" : "status",
        node: (
          <Entry
            icon={a.kind === "note" ? <StickyNote /> : <CircleDot />}
            title={a.kind === "note" ? t("act.note") : t("act.status_change")}
            meta={`${fmtDateTime(a.occurred_at)} · ${who(a.actor_id)}`}
          >
            <p className="whitespace-pre-wrap">{a.description || a.action}</p>
          </Entry>
        ),
      });
    }

    return items.sort((a, b) => b.at.localeCompare(a.at));
  }, [calls, tasks, activities, profiles, t]);

  const visible = history.filter((h) =>
    filter === "all" ? true
      : filter === "calls" ? h.type === "call"
      : filter === "followups" ? h.type === "followup"
      : h.type === "note" || h.type === "status",
  );

  if (isError) return <div className="text-muted-foreground">{t("share.not_found")}</div>;
  if (!lead) return <div className="text-muted-foreground">{t("common.loading")}</div>;

  const wa = whatsappHref(lead.phone);
  const website = lead.website ? (lead.website.startsWith("http") ? lead.website : `https://${lead.website}`) : null;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <Link to="/leads" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4" /> {t("leads.title")}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4 border-b pb-5">
        <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold sm:text-3xl">
            {lead.name}
            <ScoreBadge
              score={(lead as { lead_score?: number | null }).lead_score}
              tier={(lead as { lead_tier?: string | null }).lead_tier}
              size="md"
            />
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {[lead.industry, lead.address, lead.contact_person].filter(Boolean).join(" · ") || "—"}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <Select value={lead.stage} onValueChange={(v) => setStage.mutate(v as LeadStage)}>
              <SelectTrigger className={cn("h-8 w-auto gap-2 border text-sm font-medium", stageColor[lead.stage])}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LEAD_STAGES.map((s) => <SelectItem key={s} value={s}>{t(`lstage.${s}`)}</SelectItem>)}
              </SelectContent>
            </Select>
            {lead.stage === "lost" && lead.lost_reason && (
              <span className="text-sm text-muted-foreground">{t(`lost.${lead.lost_reason}`)}</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {lead.phone && (
            <Button variant="outline" asChild>
              <a href={telHref(lead.phone)}><Phone /> {displayPhone(lead.phone)}</a>
            </Button>
          )}
          {wa && (
            <Button variant="outline" asChild>
              <a href={wa} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a>
            </Button>
          )}
          <Button variant="outline" asChild>
            <Link to="/cmimore" search={{ lead: lead.id } as never}>
              <Receipt /> Krijo çmimore
            </Link>
          </Button>
          <Button variant="outline" onClick={() => setEdit(true)}>
            <Pencil /> {t("common.edit")}
          </Button>
          <Button onClick={() => { setCallEdit(null); setCallOpen(true); }}>
            <Phone /> {t("call.log")}
          </Button>
        </div>
      </div>

      {FEATURES.leadScore && <LeadScorePanel lead={lead as unknown as LeadLite} />}

      <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
        <div className="min-w-0 space-y-6">
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">{t("biz.open_followups")}</h2>
              <Button size="sm" variant="outline" onClick={() => { setTaskEdit(null); setTaskOpen(true); }}>
                <CalendarPlus /> {t("biz.schedule")}
              </Button>
            </div>
            <div className="rounded-lg border bg-card">
              {openTasks.length === 0 ? (
                <p className="px-4 py-3 text-sm text-amber-700 dark:text-amber-400">{t("biz.no_followup")}</p>
              ) : (
                <ul className="divide-y">
                  {openTasks.map((task) => <FollowUpRow key={task.id} task={task} profiles={profiles} />)}
                </ul>
              )}
            </div>
          </section>

          <section>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold">{t("biz.history")}</h2>
              <div className="flex rounded-md border p-0.5 text-sm">
                {(["all", "calls", "followups", "notes"] as const).map((f) => (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={cn("rounded px-2.5 py-1", filter === f ? "bg-muted font-medium" : "text-muted-foreground")}
                  >
                    {t(`biz.filter.${f}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg border bg-card">
              <form
                className="flex gap-2 border-b p-3"
                onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.mutate(); }}
              >
                <Textarea
                  rows={1}
                  className="min-h-9 flex-1 resize-y"
                  placeholder={t("note.placeholder")}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                <Button type="submit" variant="outline" disabled={!note.trim() || addNote.isPending}>
                  {t("note.add")}
                </Button>
              </form>
              {visible.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">{t("dash.no_activity")}</p>
              ) : (
                <ul className="divide-y">
                  {visible.map((h) => <li key={h.id}>{h.node}</li>)}
                </ul>
              )}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <div className="rounded-lg border bg-card">
            <h2 className="border-b px-4 py-2.5 text-sm font-semibold">{t("lead.details")}</h2>
            <dl className="divide-y text-sm">
              <Detail label={t("biz.contact")} value={lead.contact_person} />
              <Detail label={t("biz.phone")} value={lead.phone && <a className="tabular-nums hover:underline" href={telHref(lead.phone)}>{displayPhone(lead.phone)}</a>} />
              <Detail label={t("biz.email")} value={lead.email && <a className="hover:underline" href={`mailto:${lead.email}`}>{lead.email}</a>} />
              <Detail label={t("biz.website")} value={website && <a className="hover:underline" href={website} target="_blank" rel="noreferrer">{lead.website}</a>} />
              <Detail label={t("biz.industry")} value={lead.industry} />
              <Detail label={t("biz.location")} value={lead.address} />
              <Detail label={t("leads.source")} value={t(`source.${lead.source}`)} />
              <Detail label={t("lead.assigned")} value={profileName(profiles, lead.assigned_to)} />
              {Number(lead.deal_value) > 0 && <Detail label={t("lead.deal_value")} value={fmtCurrency(Number(lead.deal_value), lang)} />}
              <Detail label={t("lead.last_contact")} value={fmtDateTime(lead.last_contacted_at)} />
              <Detail label={t("biz.calls_count")} value={String(calls.length)} />
              <Detail label={t("biz.added")} value={fmtDate(lead.created_at)} />
            </dl>
          </div>
          {lead.notes && (
            <div className="rounded-lg border bg-card">
              <h2 className="border-b px-4 py-2.5 text-sm font-semibold">{t("biz.notes")}</h2>
              <p className="whitespace-pre-wrap px-4 py-3 text-sm">{lead.notes}</p>
            </div>
          )}
        </aside>
      </div>

      <LeadFormDialog lead={lead} open={edit} onOpenChange={setEdit} />
      <CallDialog
        leadId={lead.id} leadName={lead.name} leadStage={lead.stage} call={callEdit} open={callOpen} onOpenChange={setCallOpen}
      />
      <TaskDialog leadId={lead.id} task={taskEdit} open={taskOpen} onOpenChange={setTaskOpen} defaultKind="followup" />
    </div>
  );
}

function Entry({
  icon, title, meta, editLabel, onEdit, children,
}: { icon: ReactNode; title: ReactNode; meta: string; editLabel?: string; onEdit?: () => void; children?: ReactNode }) {
  return (
    <div className="group flex gap-3 px-4 py-3 text-sm">
      <div className="mt-0.5 text-muted-foreground [&_svg]:h-4 [&_svg]:w-4">{icon}</div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="font-medium">{title}</span>
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            {meta}
            {onEdit && (
              <button
                type="button"
                title={editLabel}
                onClick={onEdit}
                className="rounded p-1 hover:bg-muted hover:text-foreground [&_svg]:h-3.5 [&_svg]:w-3.5"
              >
                <Pencil />
              </button>
            )}
          </span>
        </div>
        {children && <div className="mt-1">{children}</div>}
      </div>
    </div>
  );
}

function Detail({ label, value }: { label: string; value?: ReactNode }) {
  return (
    <div className="flex justify-between gap-3 px-4 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right">{value || "—"}</dd>
    </div>
  );
}
