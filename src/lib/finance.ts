import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/** Financat tables aren't in the generated types; owners only (RLS). */
export const fdb = supabase as unknown as SupabaseClient;

export type FinKind = "income" | "expense";

export interface FinAccount {
  id: string;
  name: string;
  kind: "online" | "cash";
  starting_balance: number;
  starting_date: string;
  position: number;
}
export interface FinTransaction {
  id: string;
  kind: FinKind;
  title: string;
  category: string | null;
  amount: number;
  original_amount: number | null;
  original_currency: string;
  occurred_on: string;
  account_id: string | null;
  lead_id: string | null;
  recurring_id: string | null;
  needs_review: boolean;
  notes: string | null;
  leads?: { name: string } | null;
}
export interface FinRecurring {
  id: string;
  kind: FinKind;
  title: string;
  category: string | null;
  amount: number;
  original_amount: number | null;
  original_currency: string;
  day_of_month: number;
  next_due: string;
  account_id: string | null;
  active: boolean;
  notes: string | null;
}

export const INCOME_CATEGORIES = ["Website", "Marketing", "Meta Ads", "Chatbot", "CRM", "Tjetër"];
export const EXPENSE_CATEGORIES = ["Abonime", "Reklama", "Pajisje", "Transport", "Tjetër"];

export async function loadFinance() {
  // Book any monthly entry that came due since the last visit (also runs daily on the server).
  await fdb.rpc("finance_run_recurring");
  const [accounts, transactions, recurring] = await Promise.all([
    fdb.from("finance_accounts").select("*").order("position"),
    fdb
      .from("finance_transactions")
      .select("*, leads(name)")
      .order("occurred_on", { ascending: false })
      .order("created_at", { ascending: false }),
    fdb.from("finance_recurring").select("*").order("created_at"),
  ]);
  const err = accounts.error ?? transactions.error ?? recurring.error;
  if (err) throw err;
  const num = <T extends { amount?: number; starting_balance?: number; original_amount?: number | null }>(r: T) => ({
    ...r,
    ...(r.amount !== undefined ? { amount: Number(r.amount) } : {}),
    ...(r.starting_balance !== undefined ? { starting_balance: Number(r.starting_balance) } : {}),
    ...(r.original_amount != null ? { original_amount: Number(r.original_amount) } : {}),
  });
  return {
    accounts: (accounts.data ?? []).map(num) as FinAccount[],
    transactions: (transactions.data ?? []).map(num) as FinTransaction[],
    recurring: (recurring.data ?? []).map(num) as FinRecurring[],
  };
}

const sign = (t: FinTransaction) => (t.kind === "income" ? t.amount : -t.amount);

/** Entries that move an account's balance: on or after its starting date. */
export function countsInBalance(t: FinTransaction, a: FinAccount) {
  return t.account_id === a.id && t.occurred_on >= a.starting_date;
}

export function accountBalance(a: FinAccount, txs: FinTransaction[]) {
  return round(a.starting_balance + txs.filter((t) => countsInBalance(t, a)).reduce((s, t) => s + sign(t), 0));
}

export function totals(txs: FinTransaction[]) {
  const income = round(txs.filter((t) => t.kind === "income").reduce((s, t) => s + t.amount, 0));
  const expense = round(txs.filter((t) => t.kind === "expense").reduce((s, t) => s + t.amount, 0));
  return { income, expense, profit: round(income - expense) };
}

/** "2026-12" → totals, newest month first. */
export function byMonth(txs: FinTransaction[]) {
  const map = new Map<string, FinTransaction[]>();
  for (const t of txs) {
    const k = t.occurred_on.slice(0, 7);
    map.set(k, [...(map.get(k) ?? []), t]);
  }
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([month, list]) => ({ month, ...totals(list) }));
}

export function round(n: number) {
  return Math.round(n * 100) / 100;
}

/** Accepts "12,50" as well as "12.50". */
export function parseAmount(v: string) {
  const n = Number(v.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? round(n) : NaN;
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Next date for a day of the month, from today on (31 → last day of shorter months). */
export function nextDueFor(day: number, from = today()) {
  const [y, m, d] = from.split("-").map(Number);
  const inMonth = (yy: number, mm: number) => {
    const last = new Date(yy, mm, 0).getDate();
    return `${yy}-${String(mm).padStart(2, "0")}-${String(Math.min(day, last)).padStart(2, "0")}`;
  };
  const thisMonth = inMonth(y, m);
  if (Number(thisMonth.slice(8)) >= d) return thisMonth;
  return m === 12 ? inMonth(y + 1, 1) : inMonth(y, m + 1);
}
