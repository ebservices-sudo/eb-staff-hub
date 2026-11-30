import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { useRole } from "@/lib/use-role";
import { TeamSecurity } from "@/components/security-panel";
import { fetchProfiles, fmtCurrency, type Call, type Lead, type Task } from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/team")({
  head: () => ({
    meta: [
      { title: "Sales team — EB Services CRM" },
      { name: "description", content: "Per-salesperson leads, calls, meetings, proposals, won deals and revenue." },
    ],
  }),
  component: TeamPage,
});

function TeamPage() {
  const { t, lang } = useT();
  const { isOwner } = useRole();

  const { data } = useQuery({
    queryKey: ["team-stats"],
    queryFn: async () => {
      const [profiles, leads, calls, tasks, proposals] = await Promise.all([
        fetchProfiles(),
        supabase.from("leads").select("id,assigned_to,stage,deal_value"),
        supabase.from("calls").select("id,created_by"),
        supabase.from("tasks").select("id,kind,assigned_to"),
        supabase.from("proposals").select("id,created_by"),
      ]);
      return {
        profiles,
        leads: (leads.data ?? []) as Pick<Lead, "id" | "assigned_to" | "stage" | "deal_value">[],
        calls: (calls.data ?? []) as Pick<Call, "id" | "created_by">[],
        tasks: (tasks.data ?? []) as Pick<Task, "id" | "kind" | "assigned_to">[],
        proposals: (proposals.data ?? []) as { id: string; created_by: string | null }[],
      };
    },
  });

  const rows = (data?.profiles ?? []).map((p) => {
    const leads = (data?.leads ?? []).filter((l) => l.assigned_to === p.id);
    const won = leads.filter((l) => l.stage === "won");
    return {
      id: p.id,
      name: p.full_name || p.email,
      leads: leads.length,
      calls: (data?.calls ?? []).filter((c) => c.created_by === p.id).length,
      meetings: (data?.tasks ?? []).filter((x) => x.assigned_to === p.id && x.kind === "meeting").length,
      proposals: (data?.proposals ?? []).filter((x) => x.created_by === p.id).length,
      won: won.length,
      revenue: won.reduce((a, l) => a + Number(l.deal_value), 0),
    };
  });

  if (!isOwner) return <div className="text-muted-foreground">{t("team.owner_only")}</div>;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <h1 className="text-2xl font-semibold">{t("team.title")}</h1>
      <div className="glass-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-xs uppercase text-muted-foreground bg-muted/60">
              <tr>
                <th className="text-left px-4 py-3 font-medium">{t("team.title")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("team.leads")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("team.calls")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("team.meetings")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("team.proposals")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("team.won")}</th>
                <th className="text-left px-4 py-3 font-medium">{t("team.revenue")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((r) => (
                <tr key={r.id} className="hover:bg-muted/60">
                  <td className="px-4 py-3 font-medium flex items-center gap-2">
                    <span className="h-7 w-7 rounded-full brand-gradient flex items-center justify-center text-xs text-white">
                      {r.name.slice(0, 1).toUpperCase()}
                    </span>
                    {r.name}
                  </td>
                  <td className="px-4 py-3">{r.leads}</td>
                  <td className="px-4 py-3">{r.calls}</td>
                  <td className="px-4 py-3">{r.meetings}</td>
                  <td className="px-4 py-3">{r.proposals}</td>
                  <td className="px-4 py-3">{r.won}</td>
                  <td className="px-4 py-3 text-emerald-700 dark:text-emerald-400">{fmtCurrency(r.revenue, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <TeamSecurity />
    </div>
  );
}
