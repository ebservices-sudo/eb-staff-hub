export interface DocItem {
  id?: string;
  group_label?: string | null;
  plan_label?: string | null;
  description: string;
  includes?: string | null;
  period?: string | null;
  quantity: number;
  unit_price: number;
  position: number;
}

export interface DocData {
  kind: "proposal" | "contract";
  id: string;
  title: string;
  client: string;
  client_legal_name?: string | null;
  contact_person?: string | null;
  client_address?: string | null;
  client_email?: string | null;
  client_phone?: string | null;
  client_tax_id?: string | null;
  intro?: string | null;
  terms?: string | null;
  plan?: string | null;
  status: string;
  vat_rate: number;
  vat_enabled: boolean;
  billing_cycle?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  valid_until?: string | null;
  signer_name?: string | null;
  created_at: string;
  public_token?: string | null;
  items: DocItem[];
}

export function docTotals(items: DocItem[], vatRate: number, vatEnabled: boolean) {
  const subtotal = items.reduce((a, i) => a + Number(i.quantity || 0) * Number(i.unit_price || 0), 0);
  const vat = vatEnabled ? (subtotal * Number(vatRate || 0)) / 100 : 0;
  return { subtotal, vat, total: subtotal + vat };
}

export function money(n: number, lang: string) {
  return new Intl.NumberFormat(lang === "sq" ? "sq-AL" : "en-US", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 2,
  }).format(Number.isFinite(n) ? n : 0);
}

export function docNumber(kind: "proposal" | "contract", id: string, createdAt: string) {
  const year = new Date(createdAt).getFullYear();
  const short = id.replace(/-/g, "").slice(0, 6).toUpperCase();
  return `${kind === "contract" ? "KTR" : "PRP"}-${year}-${short}`;
}

/** Groups items by their group label, preserving document order. */
export function groupItems(items: DocItem[]) {
  const sorted = items.slice().sort((a, b) => a.position - b.position);
  const groups: { label: string | null; items: DocItem[] }[] = [];
  for (const item of sorted) {
    const label = item.group_label?.trim() ? item.group_label.trim() : null;
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  }
  return groups;
}

/** Badge palette for plan chips, mirroring the EB Services pricing sheet. */
export function planChipClass(plan: string | null | undefined, index: number) {
  const p = (plan ?? "").toLowerCase();
  if (p.includes("premium")) return "bg-[oklch(0.5_0.2_295)] text-white";
  if (p.includes("business")) return "bg-primary text-white";
  if (p.includes("standard") || p.includes("basic")) return "bg-paper-soft text-paper-ink border border-paper-line";
  return index % 2 === 0 ? "bg-paper-soft text-paper-ink border border-paper-line" : "bg-primary text-white";
}

export const CONTRACT_STATUSES = ["draft", "sent", "signed", "declined", "expired"] as const;
export type ContractStatus = (typeof CONTRACT_STATUSES)[number];

export const BILLING_CYCLES = ["monthly", "yearly", "one_time"] as const;

export function shareUrl(kind: "proposal" | "contract", token: string) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  return `${origin}/share/${kind}/${token}`;
}
