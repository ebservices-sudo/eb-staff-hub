import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FileText, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { EmptyState, ListSkeleton, PageHeader } from "@/components/page";
import { fmtDate, fmtMoney } from "@/lib/format";
import { itemsToOffer, type ProposalRow } from "@/lib/offer-store";
import { priceOffer } from "@/lib/offer";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/proposals/")({
  head: () => ({ meta: [{ title: "Propozimet · EB Staff Hub" }] }),
  component: ProposalsListPage,
});

const STATUS_STYLE: Record<string, string> = {
  draft: "bg-muted text-muted-foreground border-border",
  sent: "bg-blue-500/10 text-blue-700 border-blue-500/25 dark:text-blue-300",
  viewed: "bg-violet-500/10 text-violet-700 border-violet-500/25 dark:text-violet-300",
  accepted: "bg-emerald-500/10 text-emerald-700 border-emerald-500/25 dark:text-emerald-300",
  rejected: "bg-red-500/10 text-red-700 border-red-500/25 dark:text-red-300",
};

/** One-time and monthly totals; older proposals fall back to a plain sum. */
function totalsOf(p: ProposalRow) {
  const offer = itemsToOffer(p);
  if (offer) {
    const t = priceOffer(offer);
    return { oneTime: t.oneTimeTotal, monthly: t.monthlyTotal, fromCatalog: true };
  }
  const sum = (p.proposal_items ?? []).reduce(
    (a, i) => a + Number(i.quantity) * Number(i.unit_price),
    0,
  );
  return { oneTime: sum, monthly: 0, fromCatalog: false };
}

function ProposalsListPage() {
  const { t } = useT();
  const { data: proposals = [], isLoading } = useQuery({
    queryKey: ["proposals"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proposals")
        .select("*, proposal_items(*)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as unknown as ProposalRow[];
    },
  });

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        kicker="Dokumentet"
        title={t("prop.title")}
        description="Çdo propozim krijohet nga Çmimorja, me çmimet tona, dhe lidhet me lead-in."
        actions={
          <Button asChild>
            <Link to="/cmimore">
              <Plus /> {t("prop.new")}
            </Link>
          </Button>
        }
      />

      {isLoading ? (
        <div className="rounded-xl border bg-card">
          <ListSkeleton rows={4} />
        </div>
      ) : proposals.length === 0 ? (
        <div className="rounded-xl border bg-card shadow-soft">
          <EmptyState
            icon={FileText}
            title="Ende asnjë propozim"
            description="Hapni Çmimoren, zgjidhni lead-in dhe shërbimet, pastaj shtypni 'Ruaj si propozim'."
            action={
              <Button asChild>
                <Link to="/cmimore">
                  <Plus /> {t("prop.new")}
                </Link>
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {proposals.map((p) => {
            const tot = totalsOf(p);
            return (
              <Link
                key={p.id}
                to="/proposals/$id"
                params={{ id: p.id }}
                className="group rounded-xl border bg-card p-4 shadow-soft transition-colors hover:border-primary/40 sm:p-5"
              >
                <div className="flex items-start gap-4">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#0d0d1c] text-white">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-semibold group-hover:text-primary">
                          {p.client}
                        </div>
                        <div className="truncate text-xs text-muted-foreground">{p.title}</div>
                      </div>
                      <span
                        className={cn(
                          "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                          STATUS_STYLE[p.status] ?? STATUS_STYLE.draft,
                        )}
                      >
                        {t(`pstatus.${p.status}`)}
                      </span>
                    </div>
                    <div className="mt-3 flex items-end justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {fmtDate(p.created_at)}
                        {p.valid_until ? ` · vlen deri ${fmtDate(p.valid_until)}` : ""}
                      </span>
                      <span className="text-right">
                        <span className="block font-semibold tabular-nums text-heading">
                          {fmtMoney(tot.oneTime)}
                        </span>
                        {tot.monthly > 0 && (
                          <span className="block text-xs tabular-nums text-muted-foreground">
                            + {fmtMoney(tot.monthly)}/muaj
                          </span>
                        )}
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
