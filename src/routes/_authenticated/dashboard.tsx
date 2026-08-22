import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Users, TrendingUp, Trophy, Target, Sparkles, Phone, CalendarClock, AlertTriangle, Euro } from "lucide-react";
import type { ReactNode } from "react";
import {
  LEAD_STAGES, OPEN_STAGES, dueBucket, fetchProfiles, fmtCurrency, fmtDateTime, profileName, stageColor,
  type Activity, type Lead, type Task,
} from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — EB Services CRM" },
      { name: "description", content: "Leads, follow-ups, calls, meetings, pipeline value and revenue at a glance." },
    ],
  }),
  component: DashboardPage,
});

type TaskRow = Task & { leads: { id: string; name: string } | null };

function DashboardPage() {
  const { t, lang } = useT();

  const { data } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const since = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
      const [leads, calls, tasks, activities] = await Promise.all([
        supabase.from("leads").select("*"),
        supabase.from("calls").select("id,occurred_at").gte("occurred_at", since),
        supabase.from("tasks").select("*, leads(id,name)").eq("status", "open").order("due_at"),
        supabase.from("activities").select("*").order("occurred_at", { ascending: false }).limit(12),
      ]);
      return {
        leads: (leads.data ?? []) as Lead[],
        callCount: (calls.data ?? []).length,
        tasks: (tasks.data ?? []) as TaskRow[],
        activities: (activities.data ?? []) as Activity[],
      };
    },
  });
  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles });

  const leads = data?.leads ?? [];
  const active = leads.filter((l) => OPEN_STAGES.includes(l.stage));
  const won = leads.filter((l) => l.stage === "won");
  const lost = leads.filter((l) => l.stage === "lost");
  const pipeline = active.reduce((a, l) => a + Number(l.deal_value), 0);
  const revenue = won.reduce((a, l) => a + Number(l.deal_value), 0);
  const conversion = won.length + lost.length === 0 ? 0 : Math.round((won.length / (won.length + lost.length)) * 100);
  const overdue = (data?.tasks ?? []).filter((x) => dueBucket(x.due_at) === "overdue");
  const meetings = (data?.tasks ?? []).filter((x) => x.kind === "meeting");
  const nextActions = active
    .filter((l) => l.next_action_at)
    .sort((a, b) => String(a.next_action_at).localeCompare(String(b.next_action_at)))
    .slice(0, 6);

  return (
    <div className="space-y-8 max-w-[1400px] mx-auto">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{t("dash.title")}</h1>
        <p className="text-sm text-muted-foreground mt-1">{t("app.tagline")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard icon={<Users className="h-5 w-5" />} label={t("dash.total_leads")} value={String(leads.length)} />
        <StatCard icon={<Sparkles className="h-5 w-5" />} label={t("dash.active_leads")} value={String(active.length)} />
        <StatCard icon={<AlertTriangle className="h-5 w-5" />} label={t("dash.overdue")} value={String(overdue.length)} danger={overdue.length > 0} />
        <StatCard icon={<Phone className="h-5 w-5" />} label={t("dash.calls")} value={String(data?.callCount ?? 0)} />
        <StatCard icon={<CalendarClock className="h-5 w-5" />} label={t("dash.meetings")} value={String(meetings.length)} />
        <StatCard icon={<TrendingUp className="h-5 w-5" />} label={t("dash.pipeline")} value={fmtCurrency(pipeline, lang)} accent />
        <StatCard icon={<Trophy className="h-5 w-5" />} label={t("dash.won_deals")} value={String(won.length)} />
        <StatCard icon={<Euro className="h-5 w-5" />} label={t("dash.revenue")} value={fmtCurrency(revenue, lang)} />
      </div>

      <div className="glass-card p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">{t("pipe.title")}</h2>
          <span className="text-sm text-muted-foreground">{t("dash.conversion")}: {conversion}%</span>
        </div>
        <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {LEAD_STAGES.map((s) => {
            const items = leads.filter((l) => l.stage === s);
            return (
              <Link key={s} to="/pipeline" className={`rounded-2xl border p-3 hover:opacity-90 transition ${stageColor[s]}`}>
                <div className="text-xs">{t(`lstage.${s}`)}</div>
                <div className="text-xl font-semibold">{items.length}</div>
                <div className="text-xs opacity-80">
                  {fmtCurrency(items.reduce((a, l) => a + Number(l.deal_value), 0), lang)}
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="glass-card p-6">
          <h2 className="text-lg font-semibold mb-4">{t("dash.next_actions")}</h2>
          {nextActions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("fu.none")}</p>
          ) : (
            <ul className="divide-y divide-white/5">
              {nextActions.map((l) => (
                <li key={l.id} className="py-3">
                  <Link to="/leads/$id" params={{ id: l.id }} className="flex items-center gap-3 hover:text-primary">
                    <span className={`text-xs px-2 py-0.5 rounded-full border ${stageColor[l.stage]}`}>{t(`lstage.${l.stage}`)}</span>
                    <span className="flex-1 min-w-0 truncate text-sm">{l.name} — {l.next_action}</span>
                    <span className={`text-xs ${dueBucket(l.next_action_at) === "overdue" ? "text-rose-300" : "text-muted-foreground"}`}>
                      {fmtDateTime(l.next_action_at)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="glass-card p-6">
          <h2 className="text-lg font-semibold mb-4">{t("dash.recent")}</h2>
          {!data?.activities.length ? (
            <p className="text-sm text-muted-foreground">{t("dash.no_activity")}</p>
          ) : (
            <ul className="divide-y divide-white/5">
              {data.activities.map((a) => (
                <li key={a.id} className="py-3 flex items-center gap-3">
                  <div className="h-8 w-8 rounded-full brand-gradient flex items-center justify-center text-[10px] text-white font-semibold shrink-0">
                    {t(`act.${a.kind}`).slice(0, 2).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm truncate">{a.description || `${a.action} ${a.entity_type}`}</div>
                    <div className="text-xs text-muted-foreground">
                      {fmtDateTime(a.occurred_at)} · {profileName(profiles, a.actor_id)}
                    </div>
                  </div>
                  {a.lead_id && (
                    <Link to="/leads/$id" params={{ id: a.lead_id }} className="text-xs text-muted-foreground hover:text-primary">
                      {t("common.view")}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, accent, danger }: { icon: ReactNode; label: string; value: string; accent?: boolean; danger?: boolean }) {
  return (
    <div className={`glass-card p-5 ${accent ? "brand-glow" : ""} ${danger ? "border-rose-500/30" : ""}`}>
      <div className="flex items-center justify-between text-muted-foreground">
        <span className="text-xs uppercase tracking-wider">{label}</span>
        <span className={danger ? "text-rose-300" : accent ? "text-primary" : ""}>{icon}</span>
      </div>
      <div className={`mt-3 text-2xl font-semibold ${danger ? "text-rose-300" : ""}`}>{value}</div>
    </div>
  );
}
