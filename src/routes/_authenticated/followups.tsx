import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Mail, Plus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { useRole } from "@/lib/use-role";
import { Button } from "@/components/ui/button";
import { TaskDialog } from "@/components/task-dialog";
import { FOLLOW_UP_SELECT, FollowUpRow, type FollowUpTask } from "@/components/follow-up-row";
import { cn } from "@/lib/utils";
import { dueBucket, fetchProfiles } from "@/lib/crm";
import { sendCallReminderTest } from "@/lib/call-reminder.functions";

export const Route = createFileRoute("/_authenticated/followups")({
  head: () => ({
    meta: [
      { title: "Follow-ups — EB Services CRM" },
      { name: "description", content: "Overdue, today, upcoming and completed follow-ups." },
    ],
  }),
  component: FollowUpsPage,
});

type Tab = "overdue" | "today" | "upcoming" | "done";
type Scope = "mine" | "all";

function FollowUpsPage() {
  const { t } = useT();
  const { uid, isOwner } = useRole();
  const [open, setOpen] = useState(false);
  const [mailing, setMailing] = useState(false);

  async function emailMe() {
    setMailing(true);
    try {
      const r = await sendCallReminderTest();
      if (r.ok) toast.success(t("fu.reminder.sent").replace("{email}", r.sentTo));
      else toast.error(r.reason === "not_configured" ? t("fu.reminder.notConfigured") : `${t("fu.reminder.failed")} (${r.reason})`);
    } catch {
      toast.error(t("fu.reminder.failed"));
    } finally {
      setMailing(false);
    }
  }
  const [tab, setTab] = useState<Tab | null>(null);
  const [scope, setScope] = useState<Scope | null>(null);
  const activeScope: Scope = scope ?? (isOwner ? "all" : "mine");

  const { data: openTasks = [], isLoading } = useQuery({
    queryKey: ["tasks", "open"],
    queryFn: async () =>
      ((await supabase.from("tasks").select(FOLLOW_UP_SELECT).eq("status", "open").order("due_at", { ascending: true, nullsFirst: false })).data ?? []) as FollowUpTask[],
  });
  const { data: doneTasks = [] } = useQuery({
    queryKey: ["tasks", "done"],
    queryFn: async () =>
      ((await supabase.from("tasks").select(FOLLOW_UP_SELECT).eq("status", "done").order("completed_at", { ascending: false }).limit(100)).data ?? []) as FollowUpTask[],
  });
  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles });

  const groups = useMemo(() => {
    const mine = (x: FollowUpTask) => activeScope === "all" || x.assigned_to === uid || (!x.assigned_to && x.created_by === uid);
    const g: Record<Tab, FollowUpTask[]> = { overdue: [], today: [], upcoming: [], done: doneTasks.filter(mine) };
    openTasks.filter(mine).forEach((x) => {
      const b = dueBucket(x.due_at);
      g[b === "none" ? "upcoming" : b].push(x);
    });
    return g;
  }, [openTasks, doneTasks, activeScope, uid]);

  const activeTab: Tab = tab ?? (groups.overdue.length ? "overdue" : "today");
  const tabs: Tab[] = ["overdue", "today", "upcoming", "done"];
  const items = groups[activeTab];

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("fu.title")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("fu.summary").replace("{today}", String(groups.today.length)).replace("{overdue}", String(groups.overdue.length))}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {isOwner && (
            <Button variant="outline" onClick={emailMe} disabled={mailing} title={t("fu.reminder.hint")}>
              <Mail /> {mailing ? t("common.loading") : t("fu.reminder.button")}
            </Button>
          )}
          <Button onClick={() => setOpen(true)}>
            <Plus /> {t("fu.new")}
          </Button>
        </div>
      </div>
      <TaskDialog open={open} onOpenChange={setOpen} defaultKind="followup" />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b">
        <div className="flex gap-1">
          {tabs.map((k) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={cn(
                "-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm",
                activeTab === k ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t(`fu.tab.${k}`)}
              {k !== "done" && (
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    k === "overdue" && groups.overdue.length ? "bg-red-600 text-white" : "bg-muted text-muted-foreground",
                  )}
                >
                  {groups[k].length}
                </span>
              )}
            </button>
          ))}
        </div>
        <div className="mb-2 flex rounded-md border p-0.5 text-sm">
          {(["mine", "all"] as const).map((s) => (
            <button
              key={s}
              onClick={() => setScope(s)}
              className={cn("rounded px-3 py-1", activeScope === s ? "bg-muted font-medium" : "text-muted-foreground")}
            >
              {t(`fu.scope.${s}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border bg-card">
        {isLoading ? (
          <p className="p-6 text-sm text-muted-foreground">{t("common.loading")}</p>
        ) : items.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">{t(`fu.empty.${activeTab}`)}</p>
        ) : (
          <ul className="divide-y">
            {items.map((task) => (
              <FollowUpRow key={task.id} task={task} profiles={profiles} showAssignee={activeScope === "all"} />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
