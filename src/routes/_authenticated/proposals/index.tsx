import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Plus, FileText } from "lucide-react";

export const Route = createFileRoute("/_authenticated/proposals/")({
  head: () => ({ meta: [{ title: "Proposals — EB Services CRM" }] }),
  component: ProposalsListPage,
});

function ProposalsListPage() {
  const { t } = useT();
  const { data: proposals = [] } = useQuery({
    queryKey: ["proposals"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proposals")
        .select("*, proposal_items(quantity, unit_price)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const statusColor: Record<string, string> = {
    draft: "bg-white/5 text-muted-foreground border-white/10",
    sent: "bg-primary/20 text-primary border-primary/30",
    viewed: "bg-accent/20 text-accent border-accent/30",
    accepted: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    rejected: "bg-destructive/20 text-destructive border-destructive/30",
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-3xl font-semibold tracking-tight">{t("prop.title")}</h1>
        <Link to="/proposals/new">
          <Button className="brand-gradient text-white border-0 hover:opacity-90">
            <Plus className="h-4 w-4 mr-1" /> {t("prop.new")}
          </Button>
        </Link>
      </div>

      {proposals.length === 0 ? (
        <div className="glass-card p-10 text-center text-muted-foreground">{t("prop.empty")}</div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {proposals.map((p) => {
            const total = (p.proposal_items ?? []).reduce(
              (a: number, i: { quantity: number; unit_price: number }) => a + Number(i.quantity) * Number(i.unit_price),
              0
            );
            return (
              <Link key={p.id} to="/proposals/$id" params={{ id: p.id }} className="glass-card p-5 hover:brand-glow transition group">
                <div className="flex items-start gap-4">
                  <div className="h-12 w-12 rounded-2xl brand-gradient flex items-center justify-center shrink-0">
                    <FileText className="h-5 w-5 text-white" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold truncate group-hover:brand-text">{p.title}</div>
                      <span className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border ${statusColor[p.status]}`}>
                        {t(`pstatus.${p.status}`)}
                      </span>
                    </div>
                    <div className="text-sm text-muted-foreground mt-0.5 truncate">{p.client}</div>
                    <div className="mt-3 flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">{new Date(p.created_at).toLocaleDateString()}</span>
                      <span className="text-base font-semibold brand-text">
                        {new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(total)}
                      </span>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
