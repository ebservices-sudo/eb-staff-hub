/**
 * Lead quality for the business finder: "can they pay" × "what are they missing".
 * Signals come only from open map data, so they are estimates; the description says why.
 */
import { serviceById } from "./catalog";
import { fmtMoney } from "./format";

export type Quality = "high" | "medium" | "low";

export interface QualityInput {
  nicheId: string;
  website: string | null;
  facebook: string | null;
  instagram: string | null;
  phone: string | null;
  email: string | null;
  hours: string | null;
  brand: string | null;
  /** How many results share this business name (branches). */
  locations: number;
}

export interface QualityResult {
  score: number; // 1–10
  quality: Quality;
  budget: string[]; // why they can likely pay
  gaps: string[]; // what they are missing
  offer: { ids: string[]; text: string };
  description: string;
}

/** Fields where clients usually spend on marketing (clinics first). */
const NICHE_BUDGET: Record<string, { points: number; reason: string }> = {
  dental: { points: 2, reason: "klinikat dentare zakonisht investojnë në klientë të rinj" },
  aesthetic: { points: 2, reason: "klinikat estetike varen shumë nga reklamat" },
  clinic: { points: 2, reason: "poliklinikat dhe laboratorët kanë qarkullim të lartë" },
  physio: { points: 1.5, reason: "fizioterapia ka paciente të përsëritur" },
  chiro: { points: 1.5, reason: "kiropraktika ka paciente të përsëritur" },
  vet: { points: 1.5, reason: "veterinerët dhe pet shop-et kanë klientë besnikë" },
  rentacar: { points: 1.5, reason: "rent a car fiton shumë nga diaspora dhe turistët" },
  fitness: { points: 1, reason: "palestrat shesin abonime mujore" },
  beauty: { points: 1, reason: "sallonet punojnë me rezervime" },
};

/** Rough check: open 6+ days a week or late hours. */
function longHours(hours: string | null) {
  if (!hours) return false;
  const h = hours.toLowerCase();
  if (h.includes("24/7")) return true;
  const sixDays = /mo-sa|mo-su|mo-fr[^;]*;\s*sa/.test(h);
  const late = /(2[0-3]|19):\d\d/.test(h);
  return sixDays || late;
}

const price = (id: string, qty = 1) => {
  const s = serviceById(id);
  return s ? fmtMoney(s.price * qty) : "";
};

export function assessLead(b: QualityInput): QualityResult {
  // --- Can they pay? ---
  const budget: string[] = [];
  let pay = 0;
  const niche = NICHE_BUDGET[b.nicheId];
  if (niche) {
    pay += niche.points;
    budget.push(niche.reason);
  }
  if (b.locations > 1) {
    pay += 1.5;
    budget.push(`ka ${b.locations} lokacione`);
  }
  if (b.brand) {
    pay += 0.5;
    budget.push("është markë/rrjet");
  }
  if (longHours(b.hours)) {
    pay += 0.5;
    budget.push("punon me orar të gjatë");
  }
  if (b.website) {
    pay += 0.5;
    budget.push("ka investuar tashmë në website");
  }

  // --- What are they missing? ---
  const gaps: string[] = [];
  let gap = 0;
  if (!b.website) {
    gap += 2;
    gaps.push("nuk ka website");
  }
  if (!b.facebook && !b.instagram) {
    gap += 1.5;
    gaps.push("nuk ka Facebook/Instagram të lidhur në hartë");
  }
  if (!b.hours) {
    gap += 0.5;
    gaps.push("oraret mungojnë në hartë (profil i dobët në Google/Maps)");
  }

  // --- What to offer first (catalog prices) ---
  const ids: string[] = [];
  if (!b.website) ids.push("website");
  if (!b.hours || !b.website) ids.push("google_maps");
  if (!b.facebook && !b.instagram) ids.push("facebook");
  ids.push("meta_design");
  const parts = ids.map((id) => {
    const s = serviceById(id)!;
    if (id === "google_maps" && b.locations > 1)
      return `${s.name} (${price(id, b.locations)} për ${b.locations} lokacione)`;
    if (id === "meta_design") return `${s.name} (${price(id)}/muaj)`;
    // Facebook setup is free with any monthly package, and Meta Ads + dizajn is always offered.
    if (id === "facebook" && ids.includes("meta_design"))
      return `${s.name} (falas me paketën mujore)`;
    return `${s.name} (${price(id)})`;
  });
  const offerText = parts.join(", ");

  const raw = pay + gap; // 0 – ~9
  const score = Math.max(1, Math.min(10, Math.round(raw + 1)));
  const quality: Quality =
    pay >= 2 && gap >= 1.5 ? "high" : pay >= 1 && gap >= 0.5 ? "medium" : "low";
  if (!b.phone) gaps.push("telefoni mungon: duhet gjetur nga Google Maps ose ARBK");

  const description = [
    budget.length ? `Buxheti: ${budget.join(", ")}.` : "Buxheti: pa sinjale të qarta.",
    gaps.length
      ? `Mungon: ${gaps.join("; ")}.`
      : "Duket i rregulluar online: oferta kryesore janë reklamat.",
    `Ofroji: ${offerText}.`,
    "Kontrolloni te 'Reklamat në Meta' nëse bëjnë reklama tani.",
  ].join(" ");

  return { score, quality, budget, gaps, offer: { ids, text: offerText }, description };
}
