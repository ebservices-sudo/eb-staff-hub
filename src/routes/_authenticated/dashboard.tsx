import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Users, TrendingUp, Trophy, Target, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — EB Services CRM" }] }),
  component: DashboardPage,
});

function DashboardPage() {
  const { t, lang } = useT();

  const { data: stats } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: async () => {
      const [{ count: totalLeads }, { count: newLeads }, { data: openDeals }, { data: wonDeals }] = await Promise.all([
        supabase.from("leads").select("id", { count: "exact", head: true }),
        supabase.from("leads").select("id", { count: "exact", head: true }).eq("status", "new"),
        supabase.from("deals").select("value").not("stage", "in", "(won,lost)"),
        supabase
          .from("deals")
          .select("value,updated_at")
          .eq("stage", "won")
          .gte("updated_at", new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString()),
      ]);
      const totalDeals = await supabase.from("deals").select("stage", { count: "exact", head: false });
      const wonCount = (totalDeals.data || []).filter((d) => d.stage === "won").length;
      const closedCount = (totalDeals.data || []).filter((d) => d.stage === "won" || d.stage === "lost").length;
      return {
        totalLeads: totalLeads ?? 0,
        newLeads: newLeads ?? 0,
        pipeline: (openDeals ?? []).reduce((a, d) => a + Number(d.value), 0),
        wonMonth: (wonDeals ?? []).reduce((a, d) => a + Number(d.value), 0),
        conversion: closedCount === 0 ? 0 : Math.round((wonCount / closedCount) * 100),
      };
    },
  });

  const { data: activities } = useQuery({
    queryKey: ["recent-activity"],
    queryFn: async () => {
      const { data } = await supabase
        .from("activities")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10);
      return data ?? [];
    },
  });

  const fmtCurrency = (n: number) =>
    new Intl.NumberFormat(lang === "sq" ? "sq-AL" : "en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

  return (
    <div className="space-y-8 max-w-7xl mx-auto">
      <div>
        <h1 className="text-3xl font-semibold tracking-tight">{t("dash.title")}</h1>
        <p className="text-sm text-muted-foreground mt-1">{t("app.tagline")}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <StatCard icon={<Users className="h-5 w-5" />} label={t("dash.total_leads")} value={String(stats?.totalLeads ?? "—")} />
        <StatCard icon={<Sparkles className="h-5 w-5" />} label={t("dash.leads_new")} value={String(stats?.newLeads ?? "—")} />
        <StatCard icon={<TrendingUp className="h-5 w-5" />} label={t("dash.pipeline")} value={stats ? fmtCurrency(stats.pipeline) : "—"} accent />
        <StatCard icon={<Trophy className="h-5 w-5" />} label={t("dash.won_month")} value={stats ? fmtCurrency(stats.wonMonth) : "—"} />
        <StatCard icon={<Target className="h-5 w-5" />} label={t("dash.conversion")} value={stats ? `${stats.conversion}%` : "—"} />
      </div>

      <div className="glass-card p-6">
        <h2 className="text-lg font-semibold mb-4">{t("dash.recent")}</h2>
        {!activities?.length ? (
          <p className="text-sm text-muted-foreground">{t("dash.no_activity")}</p>
        ) : (
          <ul className="divide-y divide-white/5">
            {activities.map((a) => (
              <li key={a.id} className="py-3 flex items-center gap-3">
                <div className="h-8 w-8 rounded-full brand-gradient flex items-center justify-center text-xs text-white font-semibold">
                  {a.entity_type.slice(0, 1).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm truncate">{a.description || `${a.action} ${a.entity_type}`}</div>
                  <div className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString()}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function StatCard({ icon, label, value, accent }: { icon: ReactNode; label: string; value: string; accent?: boolean }) {
  return (
    <div className={`glass-card p-5 ${accent ? "brand-glow" : ""}`}>
      <div className="flex items-center justify-between text-muted-foreground">
        <span className="text-xs uppercase tracking-wider">{label}</span>
        <span className={accent ? "text-primary" : ""}>{icon}</span>
      </div>
      <div className="mt-3 text-2xl font-semibold">{value}</div>
    </div>
  );
}
