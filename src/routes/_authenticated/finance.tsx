import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, Banknote, CreditCard, Minus, Plus, Repeat, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageHeader, Panel } from "@/components/page";
import { BalanceDialog, EntryDialog, RecurringDialog } from "@/components/finance-dialogs";
import { useT } from "@/lib/i18n";
import { useRole } from "@/lib/use-role";
import { fmtDate, fmtMoney, fmtMonthYear } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  accountBalance, byMonth, countsInBalance, loadFinance, today, totals,
  type FinAccount, type FinKind, type FinRecurring, type FinTransaction,
} from "@/lib/finance";

export const Route = createFileRoute("/_authenticated/finance")({
  head: () => ({ meta: [{ title: "Financat · EB Staff Hub" }] }),
  component: FinancePage,
});

type Filter = "all" | FinKind;

function FinancePage() {
  const { t, lang } = useT();
  const { isOwner, uid } = useRole();
  const [filter, setFilter] = useState<Filter>("all");
  const [entryOpen, setEntryOpen] = useState(false);
  const [entry, setEntry] = useState<FinTransaction | null>(null);
  const [newKind, setNewKind] = useState<FinKind>("income");
  const [rec, setRec] = useState<FinRecurring | null>(null);
  const [balAcc, setBalAcc] = useState<FinAccount | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["finance"],
    enabled: isOwner,
    queryFn: loadFinance,
  });

  const view = useMemo(() => {
    if (!data) return null;
    const month = today().slice(0, 7);
    const balances = data.accounts.map((a) => ({ a, balance: accountBalance(a, data.transactions) }));
    return {
      balances,
      total: Math.round(balances.reduce((s, b) => s + b.balance, 0) * 100) / 100,
      thisMonth: totals(data.transactions.filter((x) => x.occurred_on.startsWith(month))),
      allTime: totals(data.transactions),
      months: byMonth(data.transactions),
      review: data.transactions.filter((x) => x.needs_review),
      accountName: (id: string | null) => data.accounts.find((a) => a.id === id)?.name ?? null,
      inBalance: (x: FinTransaction) => data.accounts.some((a) => countsInBalance(x, a)),
    };
  }, [data]);

  if (!uid) return null;
  if (!isOwner) return <div className="text-muted-foreground">{t("fin.owner_only")}</div>;

  const open = (kind: FinKind, x: FinTransaction | null = null) => {
    setNewKind(kind);
    setEntry(x);
    setEntryOpen(true);
  };
  const list = (data?.transactions ?? []).filter((x) => filter === "all" || x.kind === filter);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title={t("fin.title")}
        description={t("fin.sub")}
        actions={
          <div className="flex gap-2">
            <Button onClick={() => open("income")} className="bg-emerald-600 text-white hover:bg-emerald-700">
              <Plus /> {t("fin.income")}
            </Button>
            <Button variant="outline" onClick={() => open("expense")}>
              <Minus /> {t("fin.expense")}
            </Button>
          </div>
        }
      />

      {error && <p className="mb-4 text-sm text-destructive">{t("toast.error")}</p>}
      {isLoading || !view || !data ? (
        <div className="h-40 animate-pulse rounded-2xl bg-muted" />
      ) : (
        <div className="space-y-5">
          {view.review.length > 0 && (
            <div className="space-y-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4" /> {t("fin.review_title")}
              </p>
              {view.review.map((x) => (
                <div key={x.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>
                    {x.title} · {fmtDate(x.occurred_on)} · ≈ {fmtMoney(x.amount, { decimals: true })}
                    {x.original_amount != null && ` (${x.original_amount} ${x.original_currency})`}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => open(x.kind, x)}>
                    {t("fin.confirm_amount")}
                  </Button>
                </div>
              ))}
            </div>
          )}

          {/* Money now, this month, all time */}
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl border bg-[#0d0d1c] p-5 text-white shadow-sm">
              <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-[#8b89ff]">
                <Wallet className="h-4 w-4" /> {t("fin.money_now")}
              </p>
              <p className="mt-2 text-4xl font-extrabold tabular-nums" style={{ fontFamily: "var(--font-display)" }}>
                {fmtMoney(view.total, { decimals: true })}
              </p>
              <ul className="mt-4 space-y-2 border-t border-white/10 pt-3 text-sm">
                {view.balances.map(({ a, balance }) => (
                  <li key={a.id} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-white/80">
                      {a.kind === "cash" ? <Banknote className="h-4 w-4" /> : <CreditCard className="h-4 w-4" />}
                      {a.name}
                    </span>
                    <span className="flex items-center gap-3">
                      <span className="font-semibold tabular-nums">{fmtMoney(balance, { decimals: true })}</span>
                      <button
                        type="button"
                        onClick={() => setBalAcc(a)}
                        className="text-xs text-[#8b89ff] hover:text-white"
                      >
                        {t("fin.fix")}
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <SummaryCard title={`${t("fin.this_month")} · ${fmtMonthYear(today(), lang)}`} s={view.thisMonth} />
            <SummaryCard title={t("fin.all_time")} s={view.allTime} />
          </div>

          <div className="grid gap-5 lg:grid-cols-[1.6fr_1fr]">
            {/* Entries */}
            <Panel
              title={t("fin.entries")}
              actions={
                <div className="inline-flex rounded-lg border bg-muted p-0.5 text-xs">
                  {(["all", "income", "expense"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFilter(f)}
                      className={cn(
                        "whitespace-nowrap rounded-md px-2.5 py-1",
                        filter === f ? "bg-card font-medium shadow-sm" : "text-muted-foreground",
                      )}
                    >
                      {t(f === "all" ? "fin.all" : f === "income" ? "fin.incomes" : "fin.expenses")}
                    </button>
                  ))}
                </div>
              }
              bodyClassName="p-0"
            >
              {list.length === 0 ? (
                <p className="p-5 text-sm text-muted-foreground">{t("fin.empty")}</p>
              ) : (
                <ul className="divide-y">
                  {list.map((x) => (
                    <li key={x.id}>
                      <button
                        type="button"
                        onClick={() => open(x.kind, x)}
                        className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-muted/50"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 truncate font-medium">
                            {x.recurring_id && <Repeat className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
                            <span className="truncate">{x.title}</span>
                          </div>
                          <div className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                            <span className="tabular-nums">{fmtDate(x.occurred_on)}</span>
                            {x.category && <span>· {x.category}</span>}
                            {x.leads?.name && <span>· {x.leads.name}</span>}
                            <span>· {view.accountName(x.account_id) ?? t("fin.no_account_short")}</span>
                            {!view.inBalance(x) && x.account_id && <span>· {t("fin.before_start")}</span>}
                            {x.needs_review && <span className="font-medium text-amber-700 dark:text-amber-400">· {t("fin.to_confirm")}</span>}
                          </div>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 font-semibold tabular-nums",
                            x.kind === "income" ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400",
                          )}
                        >
                          {x.kind === "income" ? "+" : "−"}
                          {fmtMoney(x.amount, { decimals: true })}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>

            <div className="space-y-5">
              {/* Monthly */}
              <Panel title={t("fin.recurring")} bodyClassName="p-0">
                {data.recurring.length === 0 ? (
                  <p className="p-5 text-sm text-muted-foreground">{t("fin.recurring_empty")}</p>
                ) : (
                  <ul className="divide-y">
                    {data.recurring.map((r) => (
                      <li key={r.id}>
                        <button
                          type="button"
                          onClick={() => setRec(r)}
                          className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left hover:bg-muted/50"
                        >
                          <div className="min-w-0">
                            <div className="truncate font-medium">{r.title}</div>
                            <div className="text-xs text-muted-foreground">
                              {r.active
                                ? t("fin.every_month").replace("{day}", String(r.day_of_month)).replace("{next}", fmtDate(r.next_due))
                                : t("fin.paused")}
                            </div>
                          </div>
                          <span
                            className={cn(
                              "shrink-0 text-right font-semibold tabular-nums",
                              r.kind === "income" ? "text-emerald-700 dark:text-emerald-400" : "text-red-700 dark:text-red-400",
                            )}
                          >
                            {r.original_currency !== "EUR" && "≈ "}
                            {fmtMoney(r.amount, { decimals: true })}
                            {r.original_currency !== "EUR" && r.original_amount != null && (
                              <span className="block text-xs font-normal text-muted-foreground">
                                {r.original_amount} {r.original_currency}
                              </span>
                            )}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <p className="border-t px-5 py-3 text-xs text-muted-foreground">{t("fin.recurring_hint")}</p>
              </Panel>

              {/* By month */}
              <Panel title={t("fin.by_month")} bodyClassName="p-0">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 text-left font-medium">{t("fin.month")}</th>
                      <th className="px-4 py-2 text-right font-medium">{t("fin.incomes")}</th>
                      <th className="px-4 py-2 text-right font-medium">{t("fin.expenses")}</th>
                      <th className="px-4 py-2 text-right font-medium">{t("fin.profit")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {view.months.map((m) => (
                      <tr key={m.month}>
                        <td className="px-4 py-2 whitespace-nowrap">{fmtMonthYear(`${m.month}-01`, lang)}</td>
                        <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{fmtMoney(m.income)}</td>
                        <td className="whitespace-nowrap px-4 py-2 text-right tabular-nums">{fmtMoney(m.expense)}</td>
                        <td className={cn("whitespace-nowrap px-4 py-2 text-right font-semibold tabular-nums", m.profit < 0 && "text-red-700 dark:text-red-400")}>
                          {fmtMoney(m.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            </div>
          </div>
        </div>
      )}

      <EntryDialog
        open={entryOpen}
        onOpenChange={setEntryOpen}
        entry={entry}
        defaultKind={newKind}
        accounts={data?.accounts ?? []}
      />
      <RecurringDialog open={!!rec} onOpenChange={(v) => !v && setRec(null)} item={rec} accounts={data?.accounts ?? []} />
      <BalanceDialog
        open={!!balAcc}
        onOpenChange={(v) => !v && setBalAcc(null)}
        account={balAcc}
        current={view?.balances.find((b) => b.a.id === balAcc?.id)?.balance ?? 0}
      />
    </div>
  );
}

function SummaryCard({ title, s }: { title: string; s: { income: number; expense: number; profit: number } }) {
  const { t } = useT();
  return (
    <div className="rounded-2xl border bg-card p-5 shadow-sm">
      <p className="kicker">{title}</p>
      <p
        className={cn("mt-2 text-3xl font-extrabold tabular-nums", s.profit < 0 && "text-red-700 dark:text-red-400")}
        style={{ fontFamily: "var(--font-display)" }}
      >
        {fmtMoney(s.profit, { decimals: true })}
      </p>
      <p className="text-xs text-muted-foreground">{t("fin.profit")}</p>
      <div className="mt-4 grid grid-cols-2 gap-3 border-t pt-3 text-sm">
        <div>
          <p className="text-xs text-muted-foreground">{t("fin.incomes")}</p>
          <p className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-400">{s.income ? "+" : ""}{fmtMoney(s.income, { decimals: true })}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{t("fin.expenses")}</p>
          <p className="font-semibold tabular-nums text-red-700 dark:text-red-400">{s.expense ? "−" : ""}{fmtMoney(s.expense, { decimals: true })}</p>
        </div>
      </div>
    </div>
  );
}
