import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Plus, FileSignature } from "lucide-react";
import { docTotals, money } from "@/lib/documents";

export const Route = createFileRoute("/_authenticated/contracts/")({
  head: () => ({
    meta: [
      { title: "Contracts — EB Services CRM" },
      { name: "description", content: "Create, track and share EB Services client contracts with VAT and service plans." },
      { property: "og:title", content: "Contracts — EB Services CRM" },
      { property: "og:description", content: "Create, track and share EB Services client contracts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ContractsListPage,
});

const statusColor: Record<string, string> = {
  draft: "bg-white/5 text-muted-foreground border-white/10",
  sent: "bg-primary/20 text-primary border-primary/30",
  signed: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  declined: "bg-destructive/20 text-destructive border-destructive/30",
  expired: "bg-amber-500/20 text-amber-300 border-amber-500/30",
};

function ContractsListPage() {
  const { t, lang } = useT();
  const { data: contracts = [] } = useQuery({
    queryKey: ["contracts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contracts")
        .select("*, contract_items(quantity, unit_price)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-3xl font-semibold tracking-tight">{t("contract.title")}</h1>
        <Link to="/contracts/new">
          <Button className="brand-gradient text-white border-0 hover:opacity-90">
            <Plus className="h-4 w-4 mr-1" /> {t("contract.new")}
          </Button>
        </Link>
      </div>

      {contracts.length === 0 ? (
        <div className="glass-card p-10 text-center text-muted-foreground">{t("contract.empty")}</div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {contracts.map((c) => {
            const { total } = docTotals(
              (c.contract_items ?? []).map((i, idx) => ({
                description: "",
                quantity: Number(i.quantity),
                unit_price: Number(i.unit_price),
                position: idx,
              })),
              Number(c.vat_rate),
              c.vat_enabled
            );
            return (
              <Link
                key={c.id}
                to="/contracts/$id"
                params={{ id: c.id }}
                className="glass-card p-5 hover:border-white/20 transition block"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <FileSignature className="h-4 w-4" /> {c.client}
                    </div>
                    <div className="mt-1 font-semibold truncate">{c.title}</div>
                  </div>
                  <span className={`shrink-0 rounded-full border px-3 py-1 text-xs ${statusColor[c.status]}`}>
                    {t(`cstatus.${c.status}`)}
                  </span>
                </div>
                <div className="mt-4 flex items-end justify-between">
                  <div className="text-xs text-muted-foreground">
                    {new Date(c.created_at).toLocaleDateString()}
                    {c.vat_enabled ? ` · ${t("doc.vat")} ${c.vat_rate}%` : ""}
                  </div>
                  <div className="text-lg font-semibold brand-text">{money(total, lang)}</div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
