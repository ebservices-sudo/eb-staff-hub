/**
 * Saves a price list (Offer) as a proposal in the existing `proposals` and
 * `proposal_items` tables, and reads it back. No new database columns needed:
 * - plan_label "svc:<id>" marks a catalog service line
 * - plan_label "discount" marks the discount line (negative amount, details in `includes`)
 */
import { supabase } from "@/integrations/supabase/client";
import { GROUPS, serviceById } from "./catalog";
import { discountLabel, priceOffer, type Offer, type OfferDiscount } from "./offer";

export interface ProposalItemRow {
  id?: string;
  group_label: string | null;
  plan_label: string | null;
  description: string;
  includes: string | null;
  period: string | null;
  quantity: number | string;
  unit_price: number | string;
  position: number;
}

export interface ProposalRow {
  id: string;
  lead_id: string | null;
  client: string;
  title: string;
  intro: string | null;
  valid_until: string | null;
  status: string;
  public_token: string;
  created_at: string;
  proposal_items?: ProposalItemRow[];
}

const SVC = "svc:";

export function offerToItems(offer: Offer): Omit<ProposalItemRow, "id">[] {
  const totals = priceOffer(offer);
  const rows: Omit<ProposalItemRow, "id">[] = totals.lines.map((l, i) => ({
    group_label: GROUPS.find((g) => g.id === l.service.group)?.title ?? null,
    plan_label: `${SVC}${l.service.id}`,
    description: l.service.name,
    includes: l.service.includes.join("\n") || null,
    period: l.service.billing,
    quantity: l.qty,
    // Free lines (Facebook with a monthly package) are stored at 0 so contracts copy the real amount.
    unit_price: l.free ? 0 : l.unitPrice,
    position: i,
  }));
  if (offer.discount && totals.discountAmount > 0) {
    rows.push({
      group_label: "Zbritje",
      plan_label: "discount",
      description: discountLabel(offer.discount),
      includes: JSON.stringify(offer.discount),
      period: offer.discount.appliesTo,
      quantity: 1,
      unit_price: -totals.discountAmount,
      position: rows.length,
    });
  }
  return rows;
}

/** Returns null for older proposals that were not made from the price list. */
export function itemsToOffer(p: ProposalRow): Offer | null {
  const items = (p.proposal_items ?? []).slice().sort((a, b) => a.position - b.position);
  const svc = items.filter((i) => i.plan_label?.startsWith(SVC));
  const other = items.filter((i) => !i.plan_label?.startsWith(SVC) && i.plan_label !== "discount");
  if (!svc.length || other.length) return null;

  const prices: Record<string, number> = {};
  const lines = svc
    .map((i) => {
      const id = i.plan_label!.slice(SVC.length);
      const service = serviceById(id);
      if (!service) return null;
      const price = Number(i.unit_price);
      const freeLine = id === "facebook" && price === 0;
      if (price !== service.price && !freeLine) prices[id] = price;
      return { serviceId: id, qty: Number(i.quantity) || 1 };
    })
    .filter((x): x is { serviceId: string; qty: number } => !!x);

  let discount: OfferDiscount | null = null;
  const d = items.find((i) => i.plan_label === "discount");
  if (d?.includes) {
    try {
      discount = JSON.parse(d.includes) as OfferDiscount;
    } catch {
      discount = null;
    }
  }

  return {
    leadId: p.lead_id,
    client: p.client,
    intro: p.intro ?? "",
    lines,
    discount,
    validUntil: p.valid_until ?? "",
    prices,
  };
}

/** First-year value: one-time total + 12 × monthly total. */
export function firstYearValue(offer: Offer) {
  const t = priceOffer(offer);
  return Math.round(t.oneTimeTotal + 12 * t.monthlyTotal);
}

export async function saveOfferAsProposal(input: {
  offer: Offer;
  proposalId?: string | null;
}): Promise<string> {
  const { offer } = input;
  const { data: auth } = await supabase.auth.getUser();
  const header = {
    client: offer.client.trim(),
    title: `Çmimorja për ${offer.client.trim()}`,
    intro: offer.intro.trim() || null,
    valid_until: offer.validUntil || null,
    lead_id: offer.leadId,
    vat_enabled: false,
  };

  let id = input.proposalId ?? null;
  if (id) {
    const { error } = await supabase.from("proposals").update(header).eq("id", id);
    if (error) throw error;
    const { error: delError } = await supabase
      .from("proposal_items")
      .delete()
      .eq("proposal_id", id);
    if (delError) throw delError;
  } else {
    const { data, error } = await supabase
      .from("proposals")
      .insert({ ...header, status: "draft", created_by: auth.user?.id ?? null })
      .select("id")
      .single();
    if (error || !data) throw error ?? new Error("insert failed");
    id = data.id as string;
  }

  const rows = offerToItems(offer).map((r) => ({ ...r, proposal_id: id! }));
  if (rows.length) {
    const { error } = await supabase.from("proposal_items").insert(rows as never);
    if (error) throw error;
  }
  return id!;
}
