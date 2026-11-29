import { SERVICES, isMonthly, serviceById, type Service } from "./catalog";

/** One client offer ("Çmimorja për klient"). Prices always come from the catalog. */
export interface OfferLine {
  serviceId: string;
  qty: number;
}

export interface OfferDiscount {
  kind: "percent" | "amount";
  value: number;
  appliesTo: "monthly" | "one_time";
  label: string;
}

export interface Offer {
  leadId: string | null;
  client: string;
  intro: string;
  lines: OfferLine[];
  discount: OfferDiscount | null;
  validUntil: string; // yyyy-mm-dd
  /** Price changed for this client only (service id → €). The catalog stays the same. */
  prices?: Record<string, number>;
}

/** The price used in this offer: the client-specific price if set, else the catalog price. */
export function priceOf(offer: Offer | null | undefined, service: Service): number {
  const custom = offer?.prices?.[service.id];
  return typeof custom === "number" && Number.isFinite(custom) && custom >= 0
    ? custom
    : service.price;
}

export function isCustomPrice(offer: Offer | null | undefined, service: Service) {
  return priceOf(offer, service) !== service.price;
}

export interface PricedLine {
  service: Service;
  qty: number;
  unitPrice: number;
  /** Price after the free-with-monthly rule (Facebook setup). */
  total: number;
  free: boolean;
  freeReason?: string;
}

export interface OfferTotals {
  lines: PricedLine[];
  oneTimeSubtotal: number;
  monthlySubtotal: number;
  discountAmount: number;
  oneTimeTotal: number;
  monthlyTotal: number;
}

export function defaultValidUntil(days = 30) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function emptyOffer(client = "", leadId: string | null = null): Offer {
  return {
    leadId,
    client,
    intro: "",
    lines: [],
    discount: null,
    validUntil: defaultValidUntil(),
    prices: {},
  };
}

/** Recalculates every price from the catalog; unknown service ids are dropped. */
export function priceOffer(offer: Offer): OfferTotals {
  const valid = offer.lines.filter((l) => serviceById(l.serviceId));
  const hasMonthly = valid.some((l) => isMonthly(serviceById(l.serviceId)!));

  const lines: PricedLine[] = SERVICES.filter((s) => valid.some((l) => l.serviceId === s.id)).map(
    (service) => {
      const qty = Math.max(1, Math.round(valid.find((l) => l.serviceId === service.id)!.qty || 1));
      const unitPrice = priceOf(offer, service);
      const free = service.id === "facebook" && hasMonthly;
      return {
        service,
        qty,
        unitPrice,
        total: free ? 0 : unitPrice * qty,
        free,
        freeReason: free ? "Falas me paketën mujore" : undefined,
      };
    },
  );

  const oneTimeSubtotal = lines
    .filter((l) => !isMonthly(l.service))
    .reduce((a, l) => a + l.total, 0);
  const monthlySubtotal = lines
    .filter((l) => isMonthly(l.service))
    .reduce((a, l) => a + l.total, 0);

  let discountAmount = 0;
  const d = offer.discount;
  if (d && d.value > 0) {
    const base = d.appliesTo === "monthly" ? monthlySubtotal : oneTimeSubtotal;
    discountAmount =
      d.kind === "percent" ? (base * Math.min(d.value, 100)) / 100 : Math.min(d.value, base);
    discountAmount = Math.round(discountAmount * 100) / 100;
  }

  return {
    lines,
    oneTimeSubtotal,
    monthlySubtotal,
    discountAmount,
    oneTimeTotal: oneTimeSubtotal - (d?.appliesTo === "one_time" ? discountAmount : 0),
    monthlyTotal: monthlySubtotal - (d?.appliesTo === "monthly" ? discountAmount : 0),
  };
}

/** Toggling a bundle removes the services it replaces, and vice versa. */
export function toggleService(offer: Offer, id: string): Offer {
  const on = offer.lines.some((l) => l.serviceId === id);
  if (on) return { ...offer, lines: offer.lines.filter((l) => l.serviceId !== id) };
  const svc = serviceById(id);
  let lines = [...offer.lines];
  if (svc?.replaces) lines = lines.filter((l) => !svc.replaces!.includes(l.serviceId));
  const bundle = SERVICES.find((s) => s.replaces?.includes(id));
  if (bundle) lines = lines.filter((l) => l.serviceId !== bundle.id);
  // Only one ads package at a time.
  const adsPackages = ["meta_design", "meta_only", "design_only"];
  if (adsPackages.includes(id)) lines = lines.filter((l) => !adsPackages.includes(l.serviceId));
  return { ...offer, lines: [...lines, { serviceId: id, qty: 1 }] };
}

export function discountLabel(d: OfferDiscount) {
  const what = d.appliesTo === "monthly" ? "në pagesën mujore" : "në pagesën një herë";
  const amount = d.kind === "percent" ? `${d.value}%` : `${d.value} €`;
  return d.label?.trim() ? `${d.label.trim()} (${amount})` : `Zbritje ${amount} ${what}`;
}
