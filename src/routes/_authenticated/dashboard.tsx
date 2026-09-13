import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { useRole } from "@/lib/use-role";
import { Button } from "@/components/ui/button";
import { LeadFormDialog } from "@/components/lead-form-dialog";
import { FOLLOW_UP_SELECT, FollowUpRow, type FollowUpTask } from "@/components/follow-up-row";
import { cn } from "@/lib/utils";
import {
  LEAD_STAGES, OPEN_STAGES, dueBucket, fetchProfiles, profileName, startOfDay,
  type Call, type LeadStage,
} from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — EB Services CRM" },
      { name: "description", content: "Who to contact today, overdue follow-ups and today's calls." },
    ],
  }),
  component: DashboardPage,
});

type CallRow = Call & { leads: { id: string; name: string } | null };

function DashboardPage() {
  const { t, lang } = useT();
  const { uid, isOwner } = useRole();
  const [newOpen, setNewOpen] = useState(false);

  const { data: leads = [] } = useQuery({
    queryKey: ["leads", "stages"],
    queryFn: async () => (await supabase.from("leads").select("id,stage,assigned_to")).data ?? [],
  });
  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks", "open"],
    queryFn: async () =>
      ((await supabase.from("tasks").select(FOLLOW_UP_SELECT).eq("status", "open").order("due_at", { ascending: true, nullsFirst: false })).data ?? []) as FollowUpTask[],
  });
  const { data: calls = [] } = useQuery({
    queryKey: ["calls", "today"],
    queryFn: async () =>
      ((await supabase.from("calls").select("*, leads(id,name)").gte("occurred_at", startOfDay().toISOString()).order("occurred_at", { ascending: false })).data ?? []) as CallRow[],
  });
  const { data: leadsToday = [] } = useQuery({
    queryKey: ["leads", "today"],
    queryFn: async () =>
      (await supabase.from("leads").select("id,created_by").gte("created_at", startOfDay().toISOString())).data ?? [],
  });
  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles });

  const view = useMemo(() => {
    const mineTask = (x: FollowUpTask) => isOwner || x.assigned_to === uid || (!x.assigned_to && x.created_by === uid);
    const mine = tasks.filter(mineTask);
    const weekAhead = new Date(startOfDay().getTime() + 8 * 24 * 3600 * 1000);
    return {
      overdue: mine.filter((x) => dueBucket(x.due_at) === "overdue"),
      today: mine.filter((x) => dueBucket(x.due_at) === "today"),
      upcoming: mine.filter((x) => dueBucket(x.due_at) === "upcoming" && new Date(x.due_at!) < weekAhead),
      calls: isOwner ? calls : calls.filter((c) => c.created_by === uid),
    };
  }, [tasks, calls, isOwner, uid]);

  const myCalls = calls.filter((c) => c.created_by === uid).length;
  const myLeads = leadsToday.filter((l) => l.created_by === uid).length;
  const teamToday = profiles
    .map((p) => ({
      id: p.id,
      name: p.full_name || p.email,
      calls: calls.filter((c) => c.created_by === p.id).length,
      leads: leadsToday.filter((l) => l.created_by === p.id).length,
    }))
    .sort((a, b) => b.calls - a.calls || b.leads - a.leads);
  const active = leads.filter((l) => OPEN_STAGES.includes(l.stage as LeadStage));
  const maxStage = Math.max(1, ...LEAD_STAGES.map((s) => leads.filter((l) => l.stage === s).length));
  const contactNow = [...view.overdue, ...view.today];
  const today = new Date().toLocaleDateString(lang === "sq" ? "sq-AL" : "en-GB", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("dash.title")}</h1>
          <p className="text-sm capitalize text-muted-foreground">{today}</p>
        </div>
        <Button onClick={() => setNewOpen(true)}>
          <Plus /> {t("leads.new")}
        </Button>
      </div>
      <LeadFormDialog open={newOpen} onOpenChange={setNewOpen} />

      <div className="grid grid-cols-2 divide-x divide-y rounded-lg border bg-card sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
        <Stat label={t("dash.my_calls")} value={myCalls} to="/calls" />
        <Stat label={t("dash.my_leads")} value={myLeads} to="/leads" />
        <Stat label={t("dash.due_today")} value={view.today.length} to="/followups" />
        <Stat label={t("dash.overdue_fu")} value={view.overdue.length} to="/followups" danger={view.overdue.length > 0} />
        <Stat label={t("dash.upcoming7")} value={view.upcoming.length} to="/followups" />
        <Stat label={t("dash.active")} value={active.length} to="/leads" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <section className="min-w-0 space-y-6">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">{t("dash.contact_today")}</h2>
              <Link to="/followups" className="text-sm text-primary hover:underline">{t("dash.all_followups")}</Link>
            </div>
            <div className="rounded-lg border bg-card">
              {contactNow.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">{t("dash.nothing_today")}</p>
              ) : (
                <ul className="divide-y">
                  {contactNow.map((task) => (
                    <FollowUpRow key={task.id} task={task} profiles={profiles} showAssignee={isOwner} />
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div>
            <h2 className="mb-2 font-semibold">{t("dash.upcoming7")}</h2>
            <div className="rounded-lg border bg-card">
              {view.upcoming.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">{t("fu.empty.upcoming")}</p>
              ) : (
                <ul className="divide-y">
                  {view.upcoming.slice(0, 8).map((task) => (
                    <FollowUpRow key={task.id} task={task} profiles={profiles} showAssignee={isOwner} />
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>

        <aside className="space-y-6">
          {isOwner && teamToday.length > 0 && (
            <div>
              <h2 className="mb-2 font-semibold">{t("dash.team_today")}</h2>
              <table className="w-full rounded-lg border bg-card text-sm">
                <thead className="border-b text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">{t("calls.by")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("dash.col_calls")}</th>
                    <th className="px-3 py-2 text-right font-medium">{t("dash.col_leads")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {teamToday.map((r) => (
                    <tr key={r.id}>
                      <td className="max-w-[150px] truncate px-3 py-2">{r.name}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.calls}</td>
                      <td className="px-3 py-2 text-right tabular-nums">{r.leads}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div>
            <h2 className="mb-2 font-semibold">{t("dash.by_status")}</h2>
            <ul className="space-y-1 rounded-lg border bg-card p-3 text-sm">
              {LEAD_STAGES.map((s) => {
                const n = leads.filter((l) => l.stage === s).length;
                return (
                  <li key={s} className="grid grid-cols-[110px_1fr_28px] items-center gap-2">
                    <span className="truncate text-muted-foreground">{t(`lstage.${s}`)}</span>
                    <span className="h-1.5 rounded-full bg-muted">
                      <span className="block h-full rounded-full bg-primary" style={{ width: `${(n / maxStage) * 100}%` }} />
                    </span>
                    <span className="text-right tabular-nums">{n}</span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold">{t("dash.calls_today")}</h2>
              <Link to="/calls" className="text-sm text-primary hover:underline">{t("common.view")}</Link>
            </div>
            <div className="rounded-lg border bg-card">
              {view.calls.length === 0 ? (
                <p className="p-3 text-sm text-muted-foreground">{t("calls.empty")}</p>
              ) : (
                <ul className="divide-y text-sm">
                  {view.calls.slice(0, 8).map((c) => (
                    <li key={c.id} className="px-3 py-2">
                      <div className="flex justify-between gap-2">
                        {c.leads ? (
                          <Link to="/leads/$id" params={{ id: c.leads.id }} className="truncate font-medium hover:underline">{c.leads.name}</Link>
                        ) : <span>—</span>}
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {new Date(c.occurred_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {t(`cres.${c.result}`)}{isOwner ? ` · ${profileName(profiles, c.created_by)}` : ""}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

function Stat({ label, value, to, danger }: { label: string; value: number; to: "/followups" | "/calls" | "/leads"; danger?: boolean }) {
  return (
    <Link to={to} className="px-4 py-3 hover:bg-muted/50">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn("mt-1 text-2xl font-semibold tabular-nums", danger && "text-red-400")}>{value}</div>
    </Link>
  );
}

