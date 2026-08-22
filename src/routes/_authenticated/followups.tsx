import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { CheckCircle2, Plus, AlertTriangle, CalendarClock, Clock } from "lucide-react";
import { TaskDialog } from "@/components/task-dialog";
import {
  dueBucket, fetchProfiles, fmtDateTime, logActivity, priorityColor, profileName, type Task,
} from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/followups")({
  head: () => ({
    meta: [
      { title: "Follow-ups — EB Services CRM" },
      { name: "description", content: "Overdue, due today and upcoming follow-ups, tasks and meetings." },
    ],
  }),
  component: FollowUpsPage,
});

type TaskRow = Task & { leads: { id: string; name: string } | null };

function FollowUpsPage() {
  const { t } = useT();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks"],
    queryFn: async () =>
      ((await supabase.from("tasks").select("*, leads(id,name)").eq("status", "open").order("due_at", { ascending: true })).data ?? []) as TaskRow[],
  });
  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles });

  const groups = useMemo(() => {
    const g: Record<string, TaskRow[]> = { overdue: [], today: [], upcoming: [], none: [] };
    tasks.forEach((task) => g[dueBucket(task.due_at)].push(task));
    return g;
  }, [tasks]);

  const complete = useMutation({
    mutationFn: async (task: TaskRow) => {
      const { error } = await supabase.from("tasks")
        .update({ status: "done", completed_at: new Date().toISOString() }).eq("id", task.id);
      if (error) throw error;
      if (task.lead_id) {
        await logActivity({ leadId: task.lead_id, kind: "task", action: "completed", description: `${t("task.done")}: ${task.title}` });
      }
    },
    onSuccess: () => { qc.invalidateQueries(); toast.success(t("toast.saved")); },
  });

  const sections = [
    { key: "overdue", label: t("fu.overdue"), icon: <AlertTriangle className="h-4 w-4 text-rose-300" />, ring: "border-rose-500/30" },
    { key: "today", label: t("fu.today"), icon: <CalendarClock className="h-4 w-4 text-primary" />, ring: "border-primary/30" },
    { key: "upcoming", label: t("fu.upcoming"), icon: <Clock className="h-4 w-4 text-accent" />, ring: "border-white/10" },
    { key: "none", label: t("common.none"), icon: <Clock className="h-4 w-4 text-muted-foreground" />, ring: "border-white/10" },
  ] as const;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-3xl font-semibold tracking-tight">{t("fu.title")}</h1>
        <Button className="brand-gradient text-white border-0" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4 mr-1" /> {t("task.new")}
        </Button>
      </div>
      <TaskDialog open={open} onOpenChange={setOpen} />

      {sections.map((s) => {
        const items = groups[s.key];
        if (s.key === "none" && items.length === 0) return null;
        return (
          <div key={s.key} className={`glass-card p-5 border ${s.ring}`}>
            <div className="flex items-center gap-2 mb-3">
              {s.icon}
              <h2 className="font-semibold">{s.label}</h2>
              <span className="text-xs text-muted-foreground">({items.length})</span>
            </div>
            {items.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t("fu.none")}</p>
            ) : (
              <ul className="divide-y divide-white/5">
                {items.map((task) => (
                  <li key={task.id} className="py-3 flex items-center gap-3">
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${priorityColor[task.priority]}`}>
                      {t(`tkind.${task.kind}`)}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm truncate">{task.title}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {fmtDateTime(task.due_at)} · {profileName(profiles, task.assigned_to)}
                        {task.leads ? " · " : ""}
                        {task.leads && (
                          <Link to="/leads/$id" params={{ id: task.leads.id }} className="hover:text-primary">
                            {task.leads.name}
                          </Link>
                        )}
                      </div>
                    </div>
                    <button className="text-muted-foreground hover:text-emerald-300" onClick={() => complete.mutate(task)}>
                      <CheckCircle2 className="h-5 w-5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
