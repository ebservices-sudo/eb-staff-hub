/**
 * The facts Lead Score collects about a business. Shared by the website and the
 * `lead-intel` Edge Function. Every field is optional: missing means "nuk u kontrollua".
 */

export type CheckStatus = "ok" | "not_checked" | "failed";

export interface GoogleCandidate {
  placeId: string;
  name: string;
  address: string | null;
  rating: number | null;
  reviews: number | null;
  phone: string | null;
}

export interface GoogleFacts {
  status: CheckStatus | "not_found";
  /** "manual" = typed in from Google Maps by the team (free mode). */
  source?: "api" | "manual";
  placeId?: string;
  name?: string;
  address?: string | null;
  rating?: number | null;
  reviews?: number | null;
  photos?: number | null;
  hasHours?: boolean;
  websiteUri?: string | null;
  phone?: string | null;
  mapsUrl?: string | null;
  businessStatus?: string | null;
  primaryType?: string | null;
  /** hours + phone + website + ≥10 photos */
  complete?: boolean;
  error?: string;
}

export interface WebsiteFacts {
  status: CheckStatus;
  url?: string | null;
  /** own = a real website; social = only Facebook/Instagram/Linktree…; none = confirmed no website */
  kind?: "own" | "social" | "none" | null;
  socialHost?: string | null;
  reachable?: boolean | null;
  /** PageSpeed mobile performance 0–100 */
  speed?: number | null;
  lcpSeconds?: number | null;
  mobileFriendly?: boolean | null;
  pixel?: boolean | null;
  /** Read from the homepage (null = not checked). */
  contact?: { call: boolean; whatsapp: boolean; booking: boolean; form: boolean } | null;
  instagramHandles?: string[];
  psiStatus?: CheckStatus;
  htmlStatus?: CheckStatus;
  error?: string;
}

export interface InstagramFacts {
  status: CheckStatus | "not_business" | "no_account";
  /** "manual" = typed in from the Instagram profile by the team (free mode). */
  source?: "api" | "manual";
  handle?: string | null;
  followers?: number | null;
  mediaCount?: number | null;
  postsLast30?: number | null;
  lastPostAt?: string | null;
  /** average (likes + comments) of recent posts ÷ followers, in % */
  engagement?: number | null;
  error?: string;
}

export type MetaAds = "po" | "jo" | "nuk_dihet";

export interface LeadFacts {
  google: GoogleFacts;
  website: WebsiteFacts;
  instagram: InstagramFacts;
  metaAds: MetaAds;
  /** Our niche id (dental, aesthetic, clinic, physio, chiro, vet, rentacar, fitness, beauty, other) or null. */
  nicheId: string | null;
  /** Number of locations if known (e.g. from the business finder). */
  locations?: number | null;
}

export const EMPTY_FACTS: LeadFacts = {
  google: { status: "not_checked" },
  website: { status: "not_checked" },
  instagram: { status: "not_checked" },
  metaAds: "nuk_dihet",
  nicheId: null,
};

const NICHE_WORDS: [string, RegExp][] = [
  ["dental", /dent|stomatolog|ortodont/i],
  ["aesthetic", /estet|aesthet|derma|botox|plastik/i],
  ["clinic", /poliklin|laborator|klinik|clinic|spital|ordinanc|mjek/i],
  ["physio", /fizio|physio|rehab/i],
  ["chiro", /kiro|chiro/i],
  ["vet", /vet|pet/i],
  ["rentacar", /rent|car rental|makina me qira/i],
  ["fitness", /fitness|palest|gym/i],
  ["beauty", /sallon|beauty|floktor|nail|spa/i],
];

const GOOGLE_TYPES: Record<string, string> = {
  dentist: "dental",
  dental_clinic: "dental",
  skin_care_clinic: "aesthetic",
  medical_lab: "clinic",
  medical_clinic: "clinic",
  hospital: "clinic",
  doctor: "clinic",
  physiotherapist: "physio",
  chiropractor: "chiro",
  veterinary_care: "vet",
  pet_store: "vet",
  car_rental: "rentacar",
  gym: "fitness",
  fitness_center: "fitness",
  beauty_salon: "beauty",
  hair_salon: "beauty",
  nail_salon: "beauty",
  spa: "beauty",
};

/** Our niche from the lead's industry text, else from Google's business type. */
export function detectNiche(industry?: string | null, googleType?: string | null): string | null {
  const text = industry ?? "";
  for (const [id, re] of NICHE_WORDS) if (re.test(text)) return id;
  if (googleType && GOOGLE_TYPES[googleType]) return GOOGLE_TYPES[googleType];
  return text.trim() ? "other" : null;
}

export const SOCIAL_HOSTS = [
  "facebook.com",
  "fb.com",
  "m.facebook.com",
  "instagram.com",
  "linktr.ee",
  "linkin.bio",
  "beacons.ai",
  "taplink.cc",
  "bio.link",
  "tiktok.com",
  "wa.me",
];

/** "own" for a real website, "social" for Facebook/Instagram/Linktree-style links. */
export function classifyUrl(url?: string | null): {
  kind: "own" | "social" | null;
  host: string | null;
} {
  if (!url || !url.trim()) return { kind: null, host: null };
  try {
    const u = new URL(url.startsWith("http") ? url : `https://${url}`);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    const social = SOCIAL_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
    return { kind: social ? "social" : "own", host };
  } catch {
    return { kind: null, host: null };
  }
}

/**
 * True for a public website address: http(s), a real domain name, no IP addresses or internal names.
 * shortcut: checks the name, not what it resolves to; resolve DNS too if the function ever runs next to private services.
 */
export function isPublicUrl(url: string): boolean {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/\.$/, "");
    return (
      (u.protocol === "http:" || u.protocol === "https:") &&
      !u.username &&
      !u.password &&
      /\.[a-z][a-z0-9-]*$/.test(host) &&
      !/\.(localhost|local|internal|lan|home|arpa)$/.test(host)
    );
  } catch {
    return false;
  }
}

/** Facts as short, citable sentences for the pitch. Only checked facts are listed. */
export function factList(f: LeadFacts): { id: string; text: string }[] {
  const out: { id: string; text: string }[] = [];
  const g = f.google;
  if (g.status === "ok") {
    if (g.rating != null)
      out.push({ id: "google.rating", text: `Vlerësimi në Google: ${g.rating}` });
    if (g.reviews != null)
      out.push({ id: "google.reviews", text: `Recensione në Google: ${g.reviews}` });
    if (g.photos != null)
      out.push({ id: "google.photos", text: `Foto në profilin e Google: ${g.photos}` });
    out.push({
      id: "google.hours",
      text: g.hasHours ? "Ka oraret në Google" : "Nuk ka orare në Google",
    });
    out.push({
      id: "google.complete",
      text: g.complete ? "Profili në Google është i plotë" : "Profili në Google nuk është i plotë",
    });
  } else if (g.status === "not_found") {
    out.push({ id: "google.missing", text: "Nuk u gjet profil në Google Maps" });
  }
  const w = f.website;
  if (w.kind === "none") out.push({ id: "website.none", text: "Nuk ka website" });
  if (w.kind === "social")
    out.push({
      id: "website.social",
      text: `"Website-i" është vetëm një lidhje në ${w.socialHost}`,
    });
  if (w.kind === "own") {
    out.push({ id: "website.own", text: `Ka website: ${w.url}` });
    if (w.speed != null)
      out.push({ id: "website.speed", text: `Shpejtësia në mobil (PageSpeed): ${w.speed}/100` });
    if (w.mobileFriendly != null)
      out.push({
        id: "website.mobile",
        text: w.mobileFriendly
          ? "Website-i është i përshtatur për telefon"
          : "Website-i nuk është i përshtatur për telefon",
      });
    if (w.pixel != null)
      out.push({
        id: "website.pixel",
        text: w.pixel ? "Ka Meta Pixel" : "Nuk ka Meta Pixel (nuk është gati për reklama)",
      });
    if (w.contact) {
      const c = w.contact;
      const has = [
        c.call && "thirrje",
        c.whatsapp && "WhatsApp",
        c.booking && "rezervim online",
        c.form && "formular",
      ].filter(Boolean);
      out.push({
        id: "website.contact",
        text: has.length
          ? `Në website ka: ${has.join(", ")}`
          : "Në website nuk ka buton thirrjeje, WhatsApp apo rezervimi",
      });
    }
  }
  const ig = f.instagram;
  if (ig.status === "ok") {
    if (ig.followers != null)
      out.push({ id: "instagram.followers", text: `Ndjekës në Instagram: ${ig.followers}` });
    if (ig.postsLast30 != null)
      out.push({
        id: "instagram.posts30",
        text: `Postime në 30 ditët e fundit: ${ig.postsLast30}`,
      });
    if (ig.lastPostAt)
      out.push({ id: "instagram.last", text: `Postimi i fundit: ${ig.lastPostAt.slice(0, 10)}` });
    if (ig.engagement != null)
      out.push({ id: "instagram.engagement", text: `Engagement: ${ig.engagement}%` });
  } else if (ig.status === "not_business") {
    out.push({ id: "instagram.not_business", text: "Instagrami nuk është llogari biznesi" });
  } else if (ig.status === "no_account") {
    out.push({ id: "instagram.none", text: "Nuk ka Instagram" });
  }
  if (f.metaAds === "po") out.push({ id: "meta.ads_yes", text: "Bën reklama në Meta" });
  if (f.metaAds === "jo") out.push({ id: "meta.ads_no", text: "Nuk bën reklama në Meta" });
  return out;
}
