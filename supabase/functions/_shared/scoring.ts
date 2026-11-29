/**
 * Lead Score: NEED (how much we can help) × FIT (a good client for us) → 0–100, Hot/Warm/Cold.
 * Pure code, no AI. Every rule reports whether it was checked, whether it fired and its points.
 * A rule that couldn't be checked scores 0 and is left out of the maximum, so missing data
 * never counts as a weakness or a strength.
 */
import type { LeadFacts } from "./facts.ts";

export interface ScoringConfig {
  need: Record<string, number>;
  fit: Record<string, number>;
  combine: {
    need_weight: number;
    fit_weight: number;
    hot: number;
    warm: number;
    fit_min_for_hot: number;
  };
  checks: { read_homepage: boolean };
}

export const DEFAULT_SCORING: ScoringConfig = {
  need: {
    no_website: 25,
    social_only_website: 20,
    slow_mobile: 10,
    slow_mobile_below: 50,
    medium_mobile: 5,
    medium_mobile_below: 70,
    no_contact_button: 10,
    no_pixel: 8,
    few_reviews: 10,
    few_reviews_below: 20,
    low_rating: 5,
    low_rating_below: 4.2,
    incomplete_google: 8,
    no_instagram_business: 10,
    stale_instagram: 10,
    stale_instagram_days: 30,
    few_posts: 6,
    few_posts_per_month: 4,
    low_engagement: 4,
    low_engagement_below: 1,
    no_meta_ads: 8,
  },
  fit: {
    core_niche: 25,
    other_niche: 15,
    reviews_high: 20,
    reviews_high_min: 100,
    reviews_mid: 12,
    reviews_mid_min: 40,
    reviews_low: 6,
    reviews_low_min: 15,
    top_rating: 8,
    top_rating_min: 4.5,
    several_locations: 10,
    ig_big: 8,
    ig_big_min: 2000,
    ig_mid: 4,
    ig_mid_min: 500,
    runs_ads: 8,
    own_domain: 6,
    complete_google: 5,
  },
  combine: { need_weight: 0.5, fit_weight: 0.5, hot: 70, warm: 45, fit_min_for_hot: 30 },
  checks: { read_homepage: true },
};

/** Fills gaps with defaults so older saved settings keep working when rules are added. */
export function withDefaults(cfg?: Partial<ScoringConfig> | null): ScoringConfig {
  return {
    need: { ...DEFAULT_SCORING.need, ...(cfg?.need ?? {}) },
    fit: { ...DEFAULT_SCORING.fit, ...(cfg?.fit ?? {}) },
    combine: { ...DEFAULT_SCORING.combine, ...(cfg?.combine ?? {}) },
    checks: { ...DEFAULT_SCORING.checks, ...(cfg?.checks ?? {}) },
  };
}

export type RuleState = "fired" | "not_fired" | "not_checked" | "not_applicable";

export interface RuleResult {
  id: string;
  side: "need" | "fit";
  source: "google" | "website" | "instagram" | "meta" | "lead";
  label: string;
  state: RuleState;
  points: number;
  max: number;
  /** The fact behind it, in words. */
  detail?: string;
}

export type Tier = "hot" | "warm" | "cold";

export interface ScoreResult {
  need: number | null;
  fit: number | null;
  score: number | null;
  tier: Tier | null;
  rules: RuleResult[];
  coverage: { checked: number; total: number; sources: Record<string, boolean> };
  closed: boolean;
  /** Fewer than 2 of the 4 sources checked: the score is shown but can't be Hot. */
  lowConfidence: boolean;
}

export const CORE_NICHES = ["dental", "aesthetic", "clinic"];
export const OTHER_NICHES = ["physio", "chiro", "vet", "rentacar", "fitness"];

const DAY = 86_400_000;

export function computeScore(
  f: LeadFacts,
  raw?: Partial<ScoringConfig> | null,
  now = Date.now(),
): ScoreResult {
  const c = withDefaults(raw);
  const N = c.need;
  const F = c.fit;
  const rules: RuleResult[] = [];
  const add = (r: RuleResult) => rules.push(r);
  const nc = (r: Omit<RuleResult, "state" | "points">): RuleResult => ({
    ...r,
    state: "not_checked",
    points: 0,
  });
  const na = (r: Omit<RuleResult, "state" | "points">): RuleResult => ({
    ...r,
    state: "not_applicable",
    points: 0,
  });
  const yes = (r: Omit<RuleResult, "state">): RuleResult => ({
    ...r,
    state: r.points > 0 ? "fired" : "not_fired",
  });

  const g = f.google;
  const gOk = g.status === "ok";
  const w = f.website;
  const own = w.kind === "own";
  const ig = f.instagram;
  const igOk = ig.status === "ok";

  // ---------- NEED ----------
  {
    const base = {
      id: "website",
      side: "need" as const,
      source: "website" as const,
      max: Math.max(N.no_website, N.social_only_website),
    };
    if (w.kind === "none")
      add(
        yes({
          ...base,
          label: "Nuk ka website",
          points: N.no_website,
          detail: "Nuk u gjet website te lead-i as në Google",
        }),
      );
    else if (w.kind === "social")
      add(
        yes({
          ...base,
          label: '"Website-i" është vetëm lidhje sociale',
          points: N.social_only_website,
          detail: w.socialHost ?? undefined,
        }),
      );
    else if (own) add(yes({ ...base, label: "Ka website", points: 0, detail: w.url ?? undefined }));
    else add(nc({ ...base, label: "Website" }));
  }
  {
    const base = {
      id: "speed",
      side: "need" as const,
      source: "website" as const,
      label: "Website i ngadaltë në telefon",
      max: Math.max(N.slow_mobile, N.medium_mobile),
    };
    if (!own) add(w.kind ? na(base) : nc(base));
    else if (w.speed == null) add(nc(base));
    else {
      const pts =
        w.speed < N.slow_mobile_below
          ? N.slow_mobile
          : w.speed < N.medium_mobile_below
            ? N.medium_mobile
            : 0;
      add(yes({ ...base, points: pts, detail: `PageSpeed në mobil: ${w.speed}/100` }));
    }
  }
  {
    const base = {
      id: "contact",
      side: "need" as const,
      source: "website" as const,
      label: "Pa buton thirrjeje / WhatsApp / rezervimi",
      max: N.no_contact_button,
    };
    if (!own) add(w.kind ? na(base) : nc(base));
    else if (!w.contact) add(nc(base));
    else {
      const any = w.contact.call || w.contact.whatsapp || w.contact.booking;
      add(
        yes({
          ...base,
          points: any ? 0 : N.no_contact_button,
          detail: any ? "Ka mënyrë kontakti" : "Nuk u gjet asnjë",
        }),
      );
    }
  }
  {
    const base = {
      id: "pixel",
      side: "need" as const,
      source: "website" as const,
      label: "Pa Meta Pixel (jo gati për reklama)",
      max: N.no_pixel,
    };
    if (!own) add(w.kind ? na(base) : nc(base));
    else if (w.pixel == null) add(nc(base));
    else
      add(
        yes({
          ...base,
          points: w.pixel ? 0 : N.no_pixel,
          detail: w.pixel ? "Pixel i instaluar" : "Pixel nuk u gjet",
        }),
      );
  }
  {
    const base = {
      id: "few_reviews",
      side: "need" as const,
      source: "google" as const,
      label: `Më pak se ${N.few_reviews_below} recensione`,
      max: N.few_reviews,
    };
    if (!gOk || g.reviews == null) add(nc(base));
    else
      add(
        yes({
          ...base,
          points: g.reviews < N.few_reviews_below ? N.few_reviews : 0,
          detail: `${g.reviews} recensione`,
        }),
      );
  }
  {
    const base = {
      id: "low_rating",
      side: "need" as const,
      source: "google" as const,
      label: `Vlerësim nën ${N.low_rating_below}`,
      max: N.low_rating,
    };
    if (!gOk || g.rating == null) add(nc(base));
    else
      add(
        yes({
          ...base,
          points: g.rating < N.low_rating_below ? N.low_rating : 0,
          detail: `Vlerësimi ${g.rating}`,
        }),
      );
  }
  {
    const base = {
      id: "incomplete_google",
      side: "need" as const,
      source: "google" as const,
      label: "Profili në Google jo i plotë",
      max: N.incomplete_google,
    };
    if (!gOk) add(nc(base));
    else
      add(
        yes({
          ...base,
          points: g.complete ? 0 : N.incomplete_google,
          detail:
            [
              !g.hasHours && "pa orare",
              !g.phone && "pa telefon",
              !g.websiteUri && "pa website",
              (g.photos ?? 0) < 10 && `${g.photos ?? 0} foto`,
            ]
              .filter(Boolean)
              .join(", ") || "i plotë",
        }),
      );
  }
  {
    const base = {
      id: "no_ig_business",
      side: "need" as const,
      source: "instagram" as const,
      label: "Pa Instagram biznesi",
      max: N.no_instagram_business,
    };
    if (ig.status === "not_business" || ig.status === "no_account")
      add(
        yes({
          ...base,
          points: N.no_instagram_business,
          detail: ig.status === "no_account" ? "Nuk ka Instagram" : "Llogari personale/private",
        }),
      );
    else if (igOk) add(yes({ ...base, points: 0, detail: `@${ig.handle}` }));
    else add(nc(base));
  }
  {
    const base = {
      id: "stale_ig",
      side: "need" as const,
      source: "instagram" as const,
      label: `Postimi i fundit më shumë se ${N.stale_instagram_days} ditë më parë`,
      max: N.stale_instagram,
    };
    if (!igOk)
      add(ig.status === "not_business" || ig.status === "no_account" ? na(base) : nc(base));
    else if (!ig.lastPostAt)
      add(yes({ ...base, points: N.stale_instagram, detail: "Asnjë postim" }));
    else {
      const days = Math.floor((now - new Date(ig.lastPostAt).getTime()) / DAY);
      add(
        yes({
          ...base,
          points: days > N.stale_instagram_days ? N.stale_instagram : 0,
          detail: `${days} ditë më parë`,
        }),
      );
    }
  }
  {
    const base = {
      id: "few_posts",
      side: "need" as const,
      source: "instagram" as const,
      label: `Më pak se ${N.few_posts_per_month} postime në muaj`,
      max: N.few_posts,
    };
    if (!igOk || ig.postsLast30 == null)
      add(ig.status === "not_business" || ig.status === "no_account" ? na(base) : nc(base));
    else
      add(
        yes({
          ...base,
          points: ig.postsLast30 < N.few_posts_per_month ? N.few_posts : 0,
          detail: `${ig.postsLast30} në 30 ditët e fundit`,
        }),
      );
  }
  {
    const base = {
      id: "low_engagement",
      side: "need" as const,
      source: "instagram" as const,
      label: `Engagement nën ${N.low_engagement_below}%`,
      max: N.low_engagement,
    };
    if (!igOk || ig.engagement == null)
      add(ig.status === "not_business" || ig.status === "no_account" ? na(base) : nc(base));
    else
      add(
        yes({
          ...base,
          points: ig.engagement < N.low_engagement_below ? N.low_engagement : 0,
          detail: `${ig.engagement}%`,
        }),
      );
  }
  {
    const base = {
      id: "no_meta_ads",
      side: "need" as const,
      source: "meta" as const,
      label: "Nuk bën reklama në Meta",
      max: N.no_meta_ads,
    };
    if (f.metaAds === "nuk_dihet") add(nc(base));
    else
      add(
        yes({
          ...base,
          points: f.metaAds === "jo" ? N.no_meta_ads : 0,
          detail: f.metaAds === "jo" ? "Jo" : "Po",
        }),
      );
  }

  // ---------- FIT ----------
  {
    const base = {
      id: "niche",
      side: "fit" as const,
      source: "lead" as const,
      label: "Fusha jonë",
      max: Math.max(F.core_niche, F.other_niche),
    };
    if (!f.nicheId) add(nc(base));
    else {
      const pts = CORE_NICHES.includes(f.nicheId)
        ? F.core_niche
        : OTHER_NICHES.includes(f.nicheId)
          ? F.other_niche
          : 0;
      add(yes({ ...base, points: pts, detail: f.nicheId }));
    }
  }
  {
    const base = {
      id: "popular",
      side: "fit" as const,
      source: "google" as const,
      label: "I njohur (recensione në Google)",
      max: F.reviews_high,
    };
    if (!gOk || g.reviews == null) add(nc(base));
    else {
      const r = g.reviews;
      const pts =
        r >= F.reviews_high_min
          ? F.reviews_high
          : r >= F.reviews_mid_min
            ? F.reviews_mid
            : r >= F.reviews_low_min
              ? F.reviews_low
              : 0;
      add(yes({ ...base, points: pts, detail: `${r} recensione` }));
    }
  }
  {
    const base = {
      id: "top_rating",
      side: "fit" as const,
      source: "google" as const,
      label: `Vlerësim ${F.top_rating_min}+`,
      max: F.top_rating,
    };
    if (!gOk || g.rating == null) add(nc(base));
    else
      add(
        yes({
          ...base,
          points: g.rating >= F.top_rating_min ? F.top_rating : 0,
          detail: `${g.rating}`,
        }),
      );
  }
  {
    const base = {
      id: "locations",
      side: "fit" as const,
      source: "lead" as const,
      label: "Disa lokacione",
      max: F.several_locations,
    };
    if (f.locations == null) add(nc(base));
    else
      add(
        yes({
          ...base,
          points: f.locations > 1 ? F.several_locations : 0,
          detail: `${f.locations} lokacion(e)`,
        }),
      );
  }
  {
    const base = {
      id: "ig_followers",
      side: "fit" as const,
      source: "instagram" as const,
      label: "Ndjekës në Instagram",
      max: F.ig_big,
    };
    if (!igOk || ig.followers == null) add(nc(base));
    else {
      const pts =
        ig.followers >= F.ig_big_min ? F.ig_big : ig.followers >= F.ig_mid_min ? F.ig_mid : 0;
      add(yes({ ...base, points: pts, detail: `${ig.followers} ndjekës` }));
    }
  }
  {
    const base = {
      id: "runs_ads",
      side: "fit" as const,
      source: "meta" as const,
      label: "Bën reklama (ka buxhet)",
      max: F.runs_ads,
    };
    if (f.metaAds === "nuk_dihet") add(nc(base));
    else
      add(
        yes({
          ...base,
          points: f.metaAds === "po" ? F.runs_ads : 0,
          detail: f.metaAds === "po" ? "Po" : "Jo",
        }),
      );
  }
  {
    const base = {
      id: "own_domain",
      side: "fit" as const,
      source: "website" as const,
      label: "Ka investuar në website",
      max: F.own_domain,
    };
    if (!w.kind) add(nc(base));
    else
      add(
        yes({ ...base, points: own ? F.own_domain : 0, detail: own ? (w.url ?? undefined) : "Jo" }),
      );
  }
  {
    const base = {
      id: "complete_google",
      side: "fit" as const,
      source: "google" as const,
      label: "Profil i plotë në Google",
      max: F.complete_google,
    };
    if (!gOk) add(nc(base));
    else add(yes({ ...base, points: g.complete ? F.complete_google : 0 }));
  }

  // ---------- Totals ----------
  const part = (side: "need" | "fit") => {
    const counted = rules.filter(
      (r) => r.side === side && (r.state === "fired" || r.state === "not_fired"),
    );
    const max = counted.reduce((a, r) => a + r.max, 0);
    const got = counted.reduce((a, r) => a + r.points, 0);
    return max > 0 ? Math.round((100 * got) / max) : null;
  };
  const closed =
    gOk && (g.businessStatus === "CLOSED_PERMANENTLY" || g.businessStatus === "CLOSED_TEMPORARILY");
  const need = part("need");
  let fit = part("fit");
  if (closed) fit = 0;

  const sources = {
    google: gOk || g.status === "not_found",
    website: !!w.kind,
    instagram: igOk || ig.status === "not_business" || ig.status === "no_account",
    meta: f.metaAds !== "nuk_dihet",
  };
  const checkedSources = Object.values(sources).filter(Boolean).length;
  const lowConfidence = checkedSources < 2;

  // A score needs both halves; with only one, we don't know enough to rank the lead.
  let score: number | null = null;
  if (need != null && fit != null) {
    const wsum = c.combine.need_weight + c.combine.fit_weight || 1;
    score = Math.round((need * c.combine.need_weight + fit * c.combine.fit_weight) / wsum);
  }

  let tier: Tier | null = null;
  if (score != null) {
    tier = score >= c.combine.hot ? "hot" : score >= c.combine.warm ? "warm" : "cold";
    if (tier === "hot" && fit != null && fit < c.combine.fit_min_for_hot) tier = "warm";
    if (tier === "hot" && lowConfidence) tier = "warm";
    if (closed) tier = "cold";
  }

  return {
    need,
    fit,
    score,
    tier,
    rules,
    closed,
    lowConfidence,
    coverage: { checked: checkedSources, total: 4, sources },
  };
}

export const TIER_LABEL: Record<Tier, string> = { hot: "Hot", warm: "Warm", cold: "Cold" };
