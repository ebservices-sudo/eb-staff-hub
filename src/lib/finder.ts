/**
 * Business finder. Uses OpenStreetMap open data through the public Overpass API:
 * free, no key, and allowed (we never scrape Google Maps pages).
 * Coverage depends on what has been mapped; Google Places can be added later for ratings.
 */
import { normalizePhone } from "./phone";

export interface Niche {
  id: string;
  label: string;
  /** Industry text saved on the lead. */
  industry: string;
  /** Overpass tag filters, each one `["key"="value"]` or `["key"~"regex"]`. */
  filters: string[];
  /** Words used for the Google Maps search link. */
  mapsQuery: string;
}

export const NICHES: Niche[] = [
  {
    id: "dental",
    label: "Klinikë dentare",
    industry: "Klinikë dentare",
    filters: ['["amenity"="dentist"]', '["healthcare"="dentist"]'],
    mapsQuery: "klinikë dentare",
  },
  {
    id: "aesthetic",
    label: "Klinikë estetike",
    industry: "Klinikë estetike",
    filters: [
      '["healthcare:speciality"~"dermatology|plastic_surgery|cosmetic"]',
      '["amenity"="clinic"]["name"~"estet|aesthet|derma|beauty",i]',
    ],
    mapsQuery: "klinikë estetike",
  },
  {
    id: "physio",
    label: "Fizioterapi",
    industry: "Fizioterapi",
    filters: [
      '["healthcare"="physiotherapist"]',
      '["healthcare:speciality"~"physiotherapy"]',
      '["name"~"fizio|physio",i]',
    ],
    mapsQuery: "fizioterapi",
  },
  {
    id: "chiro",
    label: "Kiropraktor",
    industry: "Kiropraktor",
    filters: ['["healthcare:speciality"~"chiropractic"]', '["name"~"kiro|chiro",i]'],
    mapsQuery: "kiropraktor",
  },
  {
    id: "vet",
    label: "Veteriner / Pet shop",
    industry: "Veteriner / Pet shop",
    filters: ['["amenity"="veterinary"]', '["shop"="pet"]'],
    mapsQuery: "veteriner",
  },
  {
    id: "clinic",
    label: "Poliklinikë / Laborator",
    industry: "Poliklinikë / Laborator",
    filters: [
      '["amenity"="clinic"]',
      '["healthcare"="clinic"]',
      '["healthcare"="laboratory"]',
      '["amenity"="doctors"]',
    ],
    mapsQuery: "poliklinikë",
  },
  {
    id: "rentacar",
    label: "Rent a car",
    industry: "Rent a car",
    filters: ['["amenity"="car_rental"]'],
    mapsQuery: "rent a car",
  },
  {
    id: "fitness",
    label: "Fitness / Palestër",
    industry: "Fitness",
    filters: ['["leisure"="fitness_centre"]', '["sport"="fitness"]'],
    mapsQuery: "palestër fitness",
  },
  {
    id: "beauty",
    label: "Sallon bukurie",
    industry: "Sallon bukurie",
    filters: ['["shop"="beauty"]', '["shop"="hairdresser"]'],
    mapsQuery: "sallon bukurie",
  },
];

export interface City {
  name: string;
  lat: number;
  lon: number;
}

export const CITIES: City[] = [
  { name: "Prishtinë", lat: 42.6629, lon: 21.1655 },
  { name: "Prizren", lat: 42.2139, lon: 20.7397 },
  { name: "Pejë", lat: 42.6593, lon: 20.2883 },
  { name: "Gjakovë", lat: 42.3803, lon: 20.4308 },
  { name: "Ferizaj", lat: 42.3702, lon: 21.1553 },
  { name: "Gjilan", lat: 42.4635, lon: 21.4694 },
  { name: "Mitrovicë", lat: 42.8914, lon: 20.866 },
  { name: "Vushtrri", lat: 42.8231, lon: 20.9675 },
  { name: "Podujevë", lat: 42.9106, lon: 21.1931 },
  { name: "Fushë Kosovë", lat: 42.6381, lon: 21.0961 },
  { name: "Lipjan", lat: 42.5217, lon: 21.1258 },
  { name: "Suharekë", lat: 42.3586, lon: 20.825 },
];

export interface FoundBusiness {
  key: string;
  name: string;
  category: string;
  address: string;
  phone: string | null;
  website: string | null;
  facebook: string | null;
  instagram: string | null;
  email: string | null;
  hours: string | null;
  lat: number;
  lon: number;
  osmUrl: string;
  score: number;
  pitch: string;
}

const ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

function buildQuery(niche: Niche, city: City, radiusKm: number) {
  const r = Math.round(radiusKm * 1000);
  const parts = niche.filters.map((f) => `nwr${f}(around:${r},${city.lat},${city.lon});`).join("");
  return `[out:json][timeout:25];(${parts});out center tags 300;`;
}

type OsmElement = {
  type: string;
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

const CATEGORY: Record<string, string> = {
  dentist: "Dentist",
  clinic: "Klinikë",
  doctors: "Mjek",
  veterinary: "Veteriner",
  pet: "Pet shop",
  car_rental: "Rent a car",
  fitness_centre: "Fitness",
  beauty: "Sallon bukurie",
  hairdresser: "Floktore",
  physiotherapist: "Fizioterapi",
  laboratory: "Laborator",
};

/** Simple, explainable fit score (1–10) and a first pitch, in Albanian. */
export function scoreBusiness(b: Omit<FoundBusiness, "score" | "pitch">): {
  score: number;
  pitch: string;
} {
  let score = 5;
  if (!b.website) score += 2;
  if (b.phone) score += 1;
  else score -= 2;
  if (b.facebook || b.instagram) score += 1;
  if (b.hours) score += 1;
  score = Math.max(1, Math.min(10, score));

  let pitch: string;
  if (!b.website && !b.facebook && !b.instagram)
    pitch = "Nuk ka website as rrjete sociale: fillo me Website + Google Maps.";
  else if (!b.website) pitch = "Ka rrjete sociale por jo website: ofroji Website + domain.";
  else if (!b.facebook && !b.instagram)
    pitch = "Ka website por jo rrjete sociale: Rregullimi i Facebook-ut + Meta Ads.";
  else pitch = "Ka website dhe rrjete sociale: Meta Ads + dizajn për më shumë termine.";
  return { score, pitch };
}

export async function findBusinesses(
  niche: Niche,
  city: City,
  radiusKm: number,
): Promise<FoundBusiness[]> {
  const body = new URLSearchParams({ data: buildQuery(niche, city, radiusKm) });
  let json: { elements?: OsmElement[] } | null = null;
  let lastError: unknown = null;
  for (const url of ENDPOINTS) {
    try {
      const res = await fetch(url, { method: "POST", body });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      json = await res.json();
      break;
    } catch (e) {
      lastError = e;
    }
  }
  if (!json) throw lastError ?? new Error("Overpass unavailable");

  const seen = new Set<string>();
  const out: FoundBusiness[] = [];
  for (const el of json.elements ?? []) {
    const t = el.tags ?? {};
    const name = t.name || t["name:sq"] || t.brand;
    if (!name) continue;
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (lat == null || lon == null) continue;
    const dedupe = name.trim().toLowerCase();
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);

    const rawPhone = t.phone || t["contact:phone"] || t["contact:mobile"] || t.mobile || null;
    const kind = t.amenity || t.healthcare || t.shop || t.leisure || "";
    const base = {
      key: `${el.type}/${el.id}`,
      name: name.trim(),
      category: CATEGORY[kind] ?? niche.label,
      address: [
        [t["addr:street"], t["addr:housenumber"]].filter(Boolean).join(" "),
        t["addr:city"] || city.name,
      ]
        .filter(Boolean)
        .join(", "),
      phone: rawPhone ? rawPhone.split(";")[0].trim() : null,
      website: t.website || t["contact:website"] || null,
      facebook: t["contact:facebook"] || t.facebook || null,
      instagram: t["contact:instagram"] || t.instagram || null,
      email: t.email || t["contact:email"] || null,
      hours: t.opening_hours || null,
      lat,
      lon,
      osmUrl: `https://www.openstreetmap.org/${el.type}/${el.id}`,
    };
    out.push({ ...base, ...scoreBusiness(base) });
  }
  return out.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export const mapsLink = (b: Pick<FoundBusiness, "name" | "lat" | "lon">) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${b.name} ${b.lat},${b.lon}`)}`;
export const mapsSearchLink = (niche: Niche, city: City) =>
  `https://www.google.com/maps/search/${encodeURIComponent(`${niche.mapsQuery} ${city.name}`)}`;
export const adLibraryLink = (name: string) =>
  `https://www.facebook.com/ads/library/?active_status=all&ad_type=all&country=XK&q=${encodeURIComponent(name)}&search_type=keyword_unordered`;
export const ARBK_URL = "https://arbk.rks-gov.net/";

export function cacheKey(nicheId: string, city: string, radius: number) {
  return `eb.finder.${nicheId}.${city}.${radius}`;
}

/** Normalized key to spot businesses that are already leads. */
export const nameKey = (s?: string | null) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
export { normalizePhone };
