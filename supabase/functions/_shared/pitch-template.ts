/**
 * Free pitch: written by rules in code (no AI, no API key, no cost).
 * Uses only checked facts and our catalog. The Claude pitch is used instead when a key exists.
 */
import { serviceById } from "./catalog.ts";
import { factList, type LeadFacts } from "./facts.ts";
import type { RuleResult } from "./scoring.ts";

export interface PitchService {
  service_id: string;
  name: string;
  reason: string;
  fact_ids: string[];
}
export interface PitchPackage {
  items: { service_id: string; name: string; billing: string; price: number; free: boolean }[];
  oneTime: number;
  monthly: number;
}

/** Catalog prices; Facebook free with any monthly service; Chatbot + CRM become the bundle. */
export function buildPackage(serviceIds: string[]): PitchPackage {
  let ids = [...new Set(serviceIds)];
  if (ids.includes("chatbot") && ids.includes("crm"))
    ids = ids.filter((i) => i !== "chatbot" && i !== "crm").concat("chatbot_crm");
  const hasMonthly = ids.some((i) => serviceById(i)?.billing === "monthly");
  const items = ids
    .filter((i) => serviceById(i))
    .map((i) => {
      const s = serviceById(i)!;
      const free = i === "facebook" && hasMonthly;
      return { service_id: i, name: s.name, billing: s.billing, price: free ? 0 : s.price, free };
    });
  return {
    items,
    oneTime: items.filter((p) => p.billing !== "monthly").reduce((a, p) => a + p.price, 0),
    monthly: items.filter((p) => p.billing === "monthly").reduce((a, p) => a + p.price, 0),
  };
}

const PATIENT_NICHES = ["dental", "aesthetic", "clinic", "physio", "chiro"];

type Lang = "sq" | "en";

export function templatePitch(input: {
  facts: LeadFacts;
  rules: RuleResult[];
  businessName: string;
  lang: Lang;
}) {
  const { facts: f, rules, businessName, lang } = input;
  const sq = lang === "sq";
  const known = new Set(factList(f).map((x) => x.id));
  const cite = (...ids: string[]) => ids.filter((id) => known.has(id));
  const fired = (id: string) => rules.some((r) => r.id === id && r.state === "fired");
  const people = PATIENT_NICHES.includes(f.nicheId ?? "")
    ? sq
      ? "pacientë"
      : "patients"
    : sq
      ? "klientë"
      : "customers";
  const g = f.google;
  const ig = f.instagram;

  // Candidate services, each with a reason built from the facts behind it, and a weight.
  const cands: (PitchService & { weight: number })[] = [];
  const add = (service_id: string, weight: number, reason: string, ids: string[]) => {
    const fact_ids = cite(...ids);
    if (!fact_ids.length || cands.some((c) => c.service_id === service_id)) return;
    cands.push({ service_id, name: serviceById(service_id)!.name, reason, fact_ids, weight });
  };

  if (f.website.kind === "none") {
    add(
      "website",
      30,
      sq
        ? `Nuk ka website, kështu që kur dikush i kërkon në Google nuk ka ku të shohë shërbimet, çmimet apo të rezervojë.${g.reviews ? ` Me ${g.reviews} recensione, njerëzit tashmë i kërkojnë.` : ""}`
        : `They have no website, so people who search for them can't see services or book.${g.reviews ? ` With ${g.reviews} reviews, people already look for them.` : ""}`,
      ["website.none", "google.reviews"],
    );
  } else if (f.website.kind === "social") {
    add(
      "website",
      26,
      sq
        ? `"Website-i" i tyre është vetëm një lidhje në ${f.website.socialHost}. Një website i vërtetë del në Google dhe e bën rezervimin më të lehtë.`
        : `Their "website" is only a ${f.website.socialHost} link. A real website shows up on Google and makes booking easier.`,
      ["website.social"],
    );
  }

  if (g.status === "not_found" || fired("incomplete_google") || fired("few_reviews")) {
    const parts: string[] = [];
    if (g.status === "not_found")
      parts.push(sq ? "nuk dalin në Google Maps" : "they don't show up on Google Maps");
    if (g.status === "ok" && !g.hasHours)
      parts.push(sq ? "mungojnë oraret" : "opening hours are missing");
    if (g.status === "ok" && (g.photos ?? 0) < 10)
      parts.push(sq ? `kanë vetëm ${g.photos ?? 0} foto` : `only ${g.photos ?? 0} photos`);
    if (g.status === "ok" && fired("few_reviews"))
      parts.push(sq ? `kanë vetëm ${g.reviews} recensione` : `only ${g.reviews} reviews`);
    add(
      "google_maps",
      g.status === "not_found" ? 24 : 18,
      sq
        ? `Në Google ${parts.join(", ")}. Një profil i plotë sjell më shumë thirrje nga ata që kërkojnë afër.`
        : `On Google ${parts.join(", ")}. A complete profile brings more calls from people searching nearby.`,
      ["google.missing", "google.hours", "google.photos", "google.reviews", "google.complete"],
    );
  }

  const igWeak =
    ig.status === "not_business" ||
    ig.status === "no_account" ||
    fired("stale_ig") ||
    fired("few_posts") ||
    fired("low_engagement");
  if (igWeak || f.metaAds === "jo") {
    const parts: string[] = [];
    if (ig.status === "no_account") parts.push(sq ? "nuk kanë Instagram" : "no Instagram");
    if (ig.status === "not_business")
      parts.push(
        sq ? "Instagrami nuk është llogari biznesi" : "Instagram isn't a business account",
      );
    if (ig.status === "ok" && ig.postsLast30 != null && fired("few_posts"))
      parts.push(
        sq
          ? `vetëm ${ig.postsLast30} postime në 30 ditë`
          : `only ${ig.postsLast30} posts in 30 days`,
      );
    if (ig.status === "ok" && fired("stale_ig") && ig.lastPostAt)
      parts.push(
        sq
          ? `postimi i fundit më ${ig.lastPostAt.slice(0, 10).split("-").reverse().join(".")}`
          : `last post on ${ig.lastPostAt.slice(0, 10)}`,
      );
    if (f.metaAds === "jo") parts.push(sq ? "nuk bëjnë reklama" : "no ads running");
    add(
      "meta_design",
      22,
      sq
        ? `${parts.length ? parts.join(", ").replace(/^./, (c) => c.toUpperCase()) + ". " : ""}Me 4 postime në muaj dhe reklama në Facebook/Instagram arrijnë ${people} të rinj çdo javë.`
        : `${parts.length ? parts.join(", ").replace(/^./, (c) => c.toUpperCase()) + ". " : ""}Four posts a month plus Facebook/Instagram ads reach new ${people} every week.`,
      [
        "instagram.none",
        "instagram.not_business",
        "instagram.posts30",
        "instagram.last",
        "instagram.engagement",
        "meta.ads_no",
      ],
    );
  }

  if (
    f.website.kind === "own" &&
    fired("pixel") &&
    !cands.some((c) => c.service_id === "meta_design")
  ) {
    add(
      "meta_only",
      14,
      sq
        ? "Website-i nuk ka Meta Pixel, kështu që reklamat nuk mund të matin rezervimet. E instalojmë dhe menaxhojmë reklamat."
        : "The website has no Meta Pixel, so ads can't measure bookings. We install it and run the ads.",
      ["website.pixel"],
    );
  }

  if (f.website.kind === "own" && fired("contact")) {
    add(
      "chatbot",
      12,
      sq
        ? "Në website nuk ka buton thirrjeje, WhatsApp apo rezervimi. Chatbot-i u përgjigjet 24/7 dhe mbledh kërkesat për termine."
        : "The website has no call, WhatsApp or booking button. The chatbot answers 24/7 and collects appointment requests.",
      ["website.contact"],
    );
  }

  const services = cands.sort((a, b) => b.weight - a.weight).slice(0, 3);
  const pkg = buildPackage(services.map((s) => s.service_id));

  // Openers built around the strongest fact.
  const top = services[0];
  const hook = top ? top.reason.split(". ")[0].replace(/\.$/, "") : null;
  const whatsapp = sq
    ? `Përshëndetje! Jemi EB Services, agjenci marketingu nga Prishtina. ${hook ? `Pamë që ${hook.charAt(0).toLowerCase()}${hook.slice(1)}.` : `Shikuam si duket ${businessName} online.`} Kemi ndihmuar biznese si ${businessName} të marrin më shumë ${people}. A keni 5 minuta këtë javë të flasim?`
    : `Hi! We're EB Services, a marketing agency from Prishtina. ${hook ? `We noticed that ${hook.charAt(0).toLowerCase()}${hook.slice(1)}.` : `We looked at how ${businessName} appears online.`} We help businesses like yours get more ${people}. Do you have 5 minutes this week?`;
  const call_opener = sq
    ? `Mirëdita, jam nga EB Services. Po ju telefonoj shkurt për ${businessName}: ${hook ? `pamë që ${hook.charAt(0).toLowerCase()}${hook.slice(1)}` : "shikuam praninë tuaj online"}. Ne merremi pikërisht me këtë, që ${people} t'ju gjejnë më lehtë dhe të rezervojnë. A keni dy minuta t'ju tregoj si do ta bënim për ju?`
    : `Hello, this is EB Services. A quick call about ${businessName}: ${hook ? `we noticed that ${hook.charAt(0).toLowerCase()}${hook.slice(1)}` : "we looked at your online presence"}. That's exactly what we fix, so ${people} find you and book more easily. Do you have two minutes?`;

  const cheapest = pkg.items.filter((i) => !i.free).sort((a, b) => a.price - b.price)[0];
  const objections = [
    {
      objection: sq ? "Nuk kemi buxhet tani." : "We don't have the budget right now.",
      answer: cheapest
        ? sq
          ? `E kuptoj. Mund të fillojmë vetëm me ${cheapest.name} (${cheapest.price} €${cheapest.billing === "monthly" ? "/muaj" : ""}) dhe të shtojmë më vonë kur të shihni rezultate.`
          : `Understood. We can start with just ${cheapest.name} (€${cheapest.price}${cheapest.billing === "monthly" ? "/month" : ""}) and add more once you see results.`
        : sq
          ? "E kuptoj. Fillojmë me hapin më të vogël dhe shtojmë kur të shihni rezultate."
          : "Understood. We start with the smallest step and add more once you see results.",
    },
    f.website.kind === "none" || f.website.kind === "social"
      ? {
          objection: sq
            ? "Na mjafton Instagrami / Facebooku."
            : "Instagram / Facebook is enough for us.",
          answer: sq
            ? "Rrjetet sociale ndihmojnë, por kur dikush kërkon në Google del ai që ka website dhe profil të plotë. Website-i punon për ju edhe kur nuk postoni."
            : "Social media helps, but on Google the ones with a website and a complete profile win. A website works for you even when you don't post.",
        }
      : {
          objection: sq
            ? "Kemi provuar reklama dhe nuk funksionuan."
            : "We tried ads and they didn't work.",
          answer: sq
            ? "Prandaj punojmë minimum 3 muaj: muaji i parë shërben për testim, pastaj rrisim atë që sjell rezervime, me raport çdo muaj."
            : "That's why we work for at least 3 months: the first month is for testing, then we scale what brings bookings, with a monthly report.",
        },
  ];

  return {
    status: services.length ? ("ok" as const) : ("not_checked" as const),
    reason: services.length ? undefined : "no_facts",
    source: "template" as const,
    lang,
    services: services.map(({ weight: _w, ...s }) => s),
    package: pkg,
    whatsapp,
    call_opener,
    objections,
    cost: 0,
  };
}
