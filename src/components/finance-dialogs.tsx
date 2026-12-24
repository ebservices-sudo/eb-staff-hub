import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { DeleteButton } from "@/components/delete-button";
import {
  EXPENSE_CATEGORIES, INCOME_CATEGORIES, fdb, nextDueFor, parseAmount, today,
  type FinAccount, type FinKind, type FinRecurring, type FinTransaction,
} from "@/lib/finance";

const NONE = "none";

function useLeads(open: boolean) {
  return useQuery({
    queryKey: ["leads-mini"],
    enabled: open,
    queryFn: async () => (await supabase.from("leads").select("id,name").order("name")).data ?? [],
  });
}

function KindSwitch({ kind, onChange }: { kind: FinKind; onChange: (k: FinKind) => void }) {
  const { t } = useT();
  return (
    <div className="grid grid-cols-2 gap-1 rounded-lg border bg-muted p-1">
      {(["income", "expense"] as const).map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onChange(k)}
          className={cn(
            "rounded-md px-3 py-1.5 text-sm font-medium",
            kind === k
              ? k === "income"
                ? "bg-card text-emerald-700 shadow-sm dark:text-emerald-400"
                : "bg-card text-red-700 shadow-sm dark:text-red-400"
              : "text-muted-foreground",
          )}
        >
          {t(k === "income" ? "fin.income" : "fin.expense")}
        </button>
      ))}
    </div>
  );
}

/** Add or edit an income / expense. New entries can also be set to repeat every month. */
export function EntryDialog({
  open, onOpenChange, entry, defaultKind = "income", accounts,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  entry?: FinTransaction | null;
  defaultKind?: FinKind;
  accounts: FinAccount[];
}) {
  const { t } = useT();
  const qc = useQueryClient();
  const [kind, setKind] = useState<FinKind>(defaultKind);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(today());
  const [account, setAccount] = useState(NONE);
  const [category, setCategory] = useState(NONE);
  const [lead, setLead] = useState(NONE);
  const [notes, setNotes] = useState("");
  const [repeat, setRepeat] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setKind(entry?.kind ?? defaultKind);
      setTitle(entry?.title ?? "");
      setAmount(entry ? String(entry.amount).replace(".", ",") : "");
      setDate(entry?.occurred_on ?? today());
      setAccount(entry ? (entry.account_id ?? NONE) : (accounts[0]?.id ?? NONE));
      setCategory(entry?.category ?? NONE);
      setLead(entry?.lead_id ?? NONE);
      setNotes(entry?.notes ?? "");
      setRepeat(false);
    }
  }
  const { data: leads = [] } = useLeads(open);
  const categories = kind === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const save = useMutation({
    mutationFn: async () => {
      const value = parseAmount(amount);
      if (!(value > 0)) throw new Error(t("fin.err_amount"));
      if (!title.trim()) throw new Error(t("fin.err_title"));
      const row = {
        kind,
        title: title.trim(),
        amount: value,
        occurred_on: date,
        account_id: account === NONE ? null : account,
        category: category === NONE ? null : category,
        lead_id: kind === "income" && lead !== NONE ? lead : null,
        notes: notes.trim() || null,
        // Typing the amount of an automatic entry confirms it.
        needs_review: false,
      };
      if (entry) {
        const { error } = await fdb.from("finance_transactions").update(row).eq("id", entry.id);
        if (error) throw error;
        return;
      }
      let recurringId: string | null = null;
      if (repeat) {
        const day = Number(date.slice(8));
        const { data, error } = await fdb
          .from("finance_recurring")
          .insert({
            kind, title: row.title, category: row.category, amount: value, day_of_month: day,
            next_due: nextDueFor(day, nextDayAfter(date)), account_id: row.account_id,
          })
          .select("id")
          .single();
        if (error) throw error;
        recurringId = data.id;
      }
      const { error } = await fdb.from("finance_transactions").insert({ ...row, recurring_id: recurringId });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["finance"] });
      toast.success(t("fin.saved"));
      onOpenChange(false);
    },
    onError: (e) => toast.error((e as Error).message || t("toast.error")),
  });

  const del = useMutation({
    mutationFn: async () => {
      const { error } = await fdb.from("finance_transactions").delete().eq("id", entry!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["finance"] });
      toast.success(t("fin.deleted"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(entry ? "fin.edit_entry" : kind === "income" ? "fin.add_income" : "fin.add_expense")}</DialogTitle>
        </DialogHeader>
        <form
          id="fin-entry"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
          className="space-y-4"
        >
          <KindSwitch kind={kind} onChange={(k) => { setKind(k); setCategory(NONE); }} />
          {entry?.needs_review && (
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
              {t("fin.review_hint")
                .replace("{orig}", `${entry.original_amount ?? ""} ${entry.original_currency}`)}
            </p>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="fin-title">{t("fin.what")}</Label>
            <Input
              id="fin-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t(kind === "income" ? "fin.what_ph_income" : "fin.what_ph_expense")}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="fin-amount">{t("fin.amount")}</Label>
              <div className="relative">
                <Input
                  id="fin-amount"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0,00"
                  className="pr-8 tabular-nums"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">€</span>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fin-date">{t("fin.date")}</Label>
              <Input id="fin-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>{t(kind === "income" ? "fin.account_in" : "fin.account_out")}</Label>
              <Select value={account} onValueChange={setAccount}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                  ))}
                  <SelectItem value={NONE}>{t("fin.no_account")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>{t("fin.category")}</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>—</SelectItem>
                  {[...new Set([...categories, ...(entry?.category ? [entry.category] : [])])].map((c) => (
                    <SelectItem key={c} value={c}>{c}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {kind === "income" && (
            <div className="space-y-1.5">
              <Label>{t("fin.client")}</Label>
              <Select value={lead} onValueChange={setLead}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>{t("fin.no_client")}</SelectItem>
                  {leads.map((l) => (
                    <SelectItem key={l.id} value={l.id}>{l.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="fin-notes">{t("fin.notes")}</Label>
            <Textarea id="fin-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {!entry && (
            <label className="flex cursor-pointer items-start gap-2 text-sm">
              <Checkbox checked={repeat} onCheckedChange={(v) => setRepeat(v === true)} className="mt-0.5" />
              <span>
                {t("fin.repeat")}
                <span className="block text-xs text-muted-foreground">{t("fin.repeat_hint")}</span>
              </span>
            </label>
          )}
        </form>
        <DialogFooter className="gap-2 sm:justify-between">
          {entry ? (
            <DeleteButton
              label={t("fin.delete")}
              title={t("fin.delete")}
              description={t("fin.delete_confirm")}
              pending={del.isPending}
              onConfirm={() => del.mutate()}
            />
          ) : <span />}
          <Button type="submit" form="fin-entry" disabled={save.isPending}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function nextDayAfter(date: string) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Edit a monthly entry: amount, the day the money is taken, account, on/off. */
export function RecurringDialog({
  open, onOpenChange, item, accounts,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  item: FinRecurring | null;
  accounts: FinAccount[];
}) {
  const { t } = useT();
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [orig, setOrig] = useState("");
  const [day, setDay] = useState("1");
  const [account, setAccount] = useState(NONE);
  const [active, setActive] = useState(true);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open && item) {
      setTitle(item.title);
      setAmount(String(item.amount).replace(".", ","));
      setOrig(item.original_amount != null ? String(item.original_amount).replace(".", ",") : "");
      setDay(String(item.day_of_month));
      setAccount(item.account_id ?? NONE);
      setActive(item.active);
    }
  }
  const foreign = item && item.original_currency !== "EUR";

  const save = useMutation({
    mutationFn: async () => {
      const value = parseAmount(amount);
      const d = Number(day);
      if (!(value > 0)) throw new Error(t("fin.err_amount"));
      if (!(d >= 1 && d <= 31)) throw new Error(t("fin.err_day"));
      const changedDay = d !== item!.day_of_month || (active && !item!.active);
      const { error } = await fdb
        .from("finance_recurring")
        .update({
          title: title.trim() || item!.title,
          amount: value,
          original_amount: foreign && orig ? parseAmount(orig) : item!.original_amount,
          day_of_month: d,
          account_id: account === NONE ? null : account,
          active,
          ...(changedDay ? { next_due: nextDueFor(d) } : {}),
        })
        .eq("id", item!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["finance"] });
      toast.success(t("fin.saved"));
      onOpenChange(false);
    },
    onError: (e) => toast.error((e as Error).message || t("toast.error")),
  });

  const del = useMutation({
    mutationFn: async () => {
      const { error } = await fdb.from("finance_recurring").delete().eq("id", item!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["finance"] });
      toast.success(t("fin.deleted"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("fin.edit_recurring")}</DialogTitle>
        </DialogHeader>
        <form
          id="fin-rec"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <Label htmlFor="rec-title">{t("fin.what")}</Label>
            <Input id="rec-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rec-amount">{t("fin.amount")}</Label>
              <div className="relative">
                <Input id="rec-amount" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} className="pr-8 tabular-nums" />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">€</span>
              </div>
            </div>
            {foreign && (
              <div className="space-y-1.5">
                <Label htmlFor="rec-orig">{t("fin.original").replace("{cur}", item!.original_currency)}</Label>
                <Input id="rec-orig" inputMode="decimal" value={orig} onChange={(e) => setOrig(e.target.value)} className="tabular-nums" />
              </div>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="rec-day">{t("fin.day")}</Label>
              <Input id="rec-day" type="number" min={1} max={31} value={day} onChange={(e) => setDay(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>{t("fin.account_out")}</Label>
              <Select value={account} onValueChange={setAccount}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {accounts.map((a) => (
                    <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>
                  ))}
                  <SelectItem value={NONE}>{t("fin.no_account")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <label className="flex cursor-pointer items-start gap-2 text-sm">
            <Checkbox checked={active} onCheckedChange={(v) => setActive(v === true)} className="mt-0.5" />
            <span>
              {t("fin.active")}
              <span className="block text-xs text-muted-foreground">{t("fin.active_hint")}</span>
            </span>
          </label>
        </form>
        <DialogFooter className="gap-2 sm:justify-between">
          <DeleteButton
            label={t("fin.delete")}
            title={t("fin.delete")}
            description={t("fin.delete_rec_confirm")}
            pending={del.isPending}
            onConfirm={() => del.mutate()}
          />
          <Button type="submit" form="fin-rec" disabled={save.isPending}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Correct an account to what is really there now (counts the cash, checks the bank app). */
export function BalanceDialog({
  open, onOpenChange, account, current,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  account: FinAccount | null;
  current: number;
}) {
  const { t } = useT();
  const qc = useQueryClient();
  const [value, setValue] = useState("");
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setValue(String(current).replace(".", ","));
  }
  const save = useMutation({
    mutationFn: async () => {
      const v = parseAmount(value);
      if (!Number.isFinite(v)) throw new Error(t("fin.err_amount"));
      // Shift the starting balance so the balance now equals what was typed; entries stay as they are.
      const { error } = await fdb
        .from("finance_accounts")
        .update({ starting_balance: Math.round((account!.starting_balance + (v - current)) * 100) / 100 })
        .eq("id", account!.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["finance"] });
      toast.success(t("fin.saved"));
      onOpenChange(false);
    },
    onError: (e) => toast.error((e as Error).message || t("toast.error")),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("fin.fix_balance")}: {account?.name}</DialogTitle>
        </DialogHeader>
        <form
          id="fin-bal"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
          className="space-y-2"
        >
          <Label htmlFor="bal">{t("fin.balance_now")}</Label>
          <div className="relative">
            <Input id="bal" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} className="pr-8 tabular-nums" />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">€</span>
          </div>
          <p className="text-xs text-muted-foreground">{t("fin.fix_balance_hint")}</p>
        </form>
        <DialogFooter>
          <Button type="submit" form="fin-bal" disabled={save.isPending}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
