import { createFileRoute, Link } from "@tanstack/react-router";
import { DeleteButton } from "@/components/delete-button";
import { deleteDocument } from "@/lib/doc-delete";
import { toast } from "sonner";
import { fmtDate, fmtMoney } from "@/lib/format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Plus, FileSignature, Pencil } from "lucide-react";

export const Route = createFileRoute("/_authenticated/contracts/")({
  head: () => ({
    meta: [
      { title: "Contracts — EB Services CRM" },
      {
        name: "description",
        content: "Create, track and share EB Services client contracts with VAT and service plans.",
      },
      { property: "og:title", content: "Contracts — EB Services CRM" },
      {
        property: "og:description",
        content: "Create, track and share EB Services client contracts.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ContractsListPage,
});

const statusColor: Record<string, string> = {
  draft: "bg-muted/60 text-muted-foreground border-border",
  sent: "bg-primary/20 text-primary border-primary/30",
  signed: "bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border-emerald-500/30",
  declined: "bg-destructive/20 text-destructive border-destructive/30",
  expired: "bg-amber-500/20 text-amber-700 dark:text-amber-400 border-amber-500/30",
};

function ContractsListPage() {
  const { t } = useT();
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: (c: { id: string; client: string; lead_id: string | null }) =>
      deleteDocument({ kind: "contract", id: c.id, client: c.client, leadId: c.lead_id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contracts"] });
      toast.success("Kontrata u fshi.");
    },
    onError: () => toast.error("Kontrata nuk u fshi. Provoni përsëri."),
  });
  const { data: contracts = [] } = useQuery({
    queryKey: ["contracts"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contracts")
        .select("*, contract_items(quantity, unit_price, period)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-semibold">{t("contract.title")}</h1>
        <Link to="/contracts/new">
          <Button className="">
            <Plus className="h-4 w-4 mr-1" /> {t("contract.new")}
          </Button>
        </Link>
      </div>

      {contracts.length === 0 ? (
        <div className="glass-card p-10 text-center text-muted-foreground">
          {t("contract.empty")}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {contracts.map((c) => {
            // One-time and monthly kept apart (discount lines carry their period too).
            const MONTHLY = ["monthly", "muaj", "mujor", "mujore", "month"];
            const lines = c.contract_items ?? [];
            const sum = (monthly: boolean) =>
              lines
                .filter((i) => MONTHLY.includes((i.period ?? "").toLowerCase()) === monthly)
                .reduce((a, i) => a + Number(i.quantity) * Number(i.unit_price), 0);
            const vat = c.vat_enabled ? 1 + Number(c.vat_rate) / 100 : 1;
            const oneTime = sum(false) * vat;
            const monthly = sum(true) * vat;
            return (
              <div key={c.id} className="relative">
                <Link
                  to="/contracts/$id"
                  params={{ id: c.id }}
                  className="glass-card block p-5 pr-12 transition hover:border-primary/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <FileSignature className="h-4 w-4" /> {c.client}
                      </div>
                      <div className="mt-1 font-semibold truncate">{c.title}</div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-3 py-1 text-xs ${statusColor[c.status]}`}
                    >
                      {t(`cstatus.${c.status}`)}
                    </span>
                  </div>
                  <div className="mt-4 flex items-end justify-between">
                    <div className="text-xs text-muted-foreground">
                      {fmtDate(c.created_at)}
                      {c.vat_enabled ? ` · ${t("doc.vat")} ${c.vat_rate}%` : ""}
                    </div>
                    <div className="text-right">
                      <div className="text-lg font-semibold tabular-nums text-heading">
                        {fmtMoney(oneTime)}
                      </div>
                      {monthly !== 0 && (
                        <div className="text-xs tabular-nums text-muted-foreground">
                          + {fmtMoney(monthly)}/muaj
                        </div>
                      )}
                    </div>
                  </div>
                </Link>
                <div className="absolute right-2 top-2 flex flex-col items-center">
                  <Link
                    to="/contracts/$id/edit"
                    params={{ id: c.id }}
                    aria-label="Ndrysho"
                    title="Ndrysho"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    <Pencil className="h-4 w-4" />
                  </Link>
                  <DeleteButton
                    compact
                    title="Ta fshij këtë kontratë?"
                    description={`Kontrata për ${c.client} fshihet përgjithmonë, bashkë me lidhjen publike. Lead-i nuk preket.`}
                    pending={remove.isPending}
                    onConfirm={() => remove.mutate(c)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
