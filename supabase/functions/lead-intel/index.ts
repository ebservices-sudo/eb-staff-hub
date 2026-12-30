/**
 * lead-intel — Lead Score server steps. Works with NO keys at all (free mode):
 *   - PageSpeed runs without a key, the homepage check needs none,
 *   - Google/Instagram facts can be typed in by hand in the app,
 *   - the pitch is written by rules in code when there is no Claude key.
 * Optional keys (Supabase secrets) make it automatic:
 *   GOOGLE_API_KEY            Places API (New) + PageSpeed Insights
 *   META_ACCESS_TOKEN         Instagram Graph API (system-user token)
 *   META_IG_USER_ID           our Instagram Business account id
 *   ANTHROPIC_API_KEY         Claude (the pitch)
 * Optional: META_GRAPH_VERSION (default v23.0), MONTHLY_COST_CAP_USD (default 20).
 *
 * The browser calls one action at a time so it can show live progress and ask the user
 * to pick a Google match or confirm an Instagram handle in between.
 */
import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.119.2";
import Anthropic from "npm:@anthropic-ai/sdk@1.14.0";
import { SERVICES, TERMS, serviceById } from "../_shared/catalog.ts";
import {
  classifyUrl,
  factList,
  isPublicUrl,
  type GoogleCandidate,
  type GoogleFacts,
  type InstagramFacts,
  type LeadFacts,
  type WebsiteFacts,
} from "../_shared/facts.ts";
import { computeScore, withDefaults, type ScoringConfig } from "../_shared/scoring.ts";
import { templatePitch } from "../_shared/pitch-template.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/** Estimated list prices (USD) per call; see README for how to check them against billing. */
const COST = {
  places_text_search: 0.035, // Text Search, Enterprise fields (rating, reviews, phone)
  places_details: 0.02, // Place Details, Enterprise fields
  claude_input_per_mtok: 2, // claude-sonnet-5-5
  claude_output_per_mtok: 10,
};
const CLAUDE_MODEL = "claude-sonnet-5-5";

const env = (k: string) => Deno.env.get(k) ?? "";
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
const fail = (code: string, message: string, status = 400) =>
  json({ error: code, message }, status);

async function withTimeout<T>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await run(ctrl.signal);
  } finally {
    clearTimeout(t);
  }
}

/** Like fetch with redirects, but every hop must be a public website (never an internal address). */
async function fetchPublic(url: string, init: RequestInit): Promise<Response> {
  for (let hop = 0; hop < 6; hop++) {
    if (!isPublicUrl(url)) throw new Error("Not a public address");
    const res = await fetch(url, { ...init, redirect: "manual" });
    const next = res.status >= 300 && res.status < 400 ? res.headers.get("location") : null;
    if (!next) return res;
    await res.body?.cancel();
    url = new URL(next, url).href;
  }
  throw new Error("Too many redirects");
}

const digits = (s?: string | null) => (s ?? "").replace(/\D/g, "").slice(-8);

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return fail("method", "POST only", 405);

  const admin = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));
  const authHeader = req.headers.get("Authorization") ?? "";
  const userClient = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: auth } = await userClient.auth.getUser();
  const user = auth.user;
  if (!user) return fail("auth", "Not signed in", 401);
  // Sessions that passed the password but not the secret PIN get nothing (see the secret_pin migration).
  const { data: verified, error: gateError } = await userClient.rpc("session_verified");
  if (gateError?.code !== "PGRST202" && verified !== true)
    return fail("pin_required", "Secret PIN required", 403);
  const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", user.id);
  if (!roles?.some((r) => r.role === "admin" || r.role === "staff"))
    return fail("forbidden", "No access", 403);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return fail("body", "Invalid JSON");
  }
  const action = String(body.action ?? "");
  const leadId = typeof body.leadId === "string" ? body.leadId : null;

  const ctx: Ctx = { admin, userId: user.id, leadId };
  try {
    switch (action) {
      case "status":
        return json({
          google: !!env("GOOGLE_API_KEY"),
          instagram: !!env("META_ACCESS_TOKEN") && !!env("META_IG_USER_ID"),
          claude: !!env("ANTHROPIC_API_KEY"),
          // Without a Claude key the pitch is written by rules (free).
          pitch: env("ANTHROPIC_API_KEY") ? "claude" : "free",
          monthSpend: await monthSpend(admin),
          monthCap: monthCap(),
        });
      case "google_search":
        return json(await googleSearch(ctx, body));
      case "google_details":
        return json(await googleDetails(ctx, String(body.placeId ?? "")));
      case "website":
        return json(await website(ctx, String(body.url ?? "")));
      case "instagram":
        return json(await instagram(ctx, String(body.handle ?? "")));
      case "pitch":
        return json(await pitch(ctx, body));
      case "save":
        return json(await save(ctx, body));
      default:
        return fail("action", `Unknown action ${action}`);
    }
  } catch (e) {
    const err = e as Error & { code?: string };
    console.error(action, err);
    return fail(err.code ?? "error", err.message, err.code === "cost_cap" ? 402 : 500);
  }
});

interface Ctx {
  admin: SupabaseClient;
  userId: string;
  leadId: string | null;
}

// ---------------------------------------------------------------------------
// Costs

function monthCap() {
  const v = Number(env("MONTHLY_COST_CAP_USD"));
  return Number.isFinite(v) && v > 0 ? v : 20;
}

async function monthSpend(admin: SupabaseClient) {
  const start = new Date();
  start.setUTCDate(1);
  start.setUTCHours(0, 0, 0, 0);
  const { data } = await admin
    .from("api_usage_log")
    .select("cost_usd")
    .gte("at", start.toISOString());
  return Math.round((data ?? []).reduce((a, r) => a + Number(r.cost_usd), 0) * 10000) / 10000;
}

async function guardCost(ctx: Ctx) {
  const spent = await monthSpend(ctx.admin);
  if (spent >= monthCap()) {
    const e = new Error(
      `Monthly cost cap reached (${spent.toFixed(2)} $ of ${monthCap()} $)`,
    ) as Error & { code: string };
    e.code = "cost_cap";
    throw e;
  }
}

async function logCost(ctx: Ctx, provider: string, sku: string, cost: number, units = 1) {
  await ctx.admin.from("api_usage_log").insert({
    user_id: ctx.userId,
    lead_id: ctx.leadId,
    provider,
    sku,
    units,
    cost_usd: Math.round(cost * 100000) / 100000,
  });
  return cost;
}

async function loadLead(ctx: Ctx) {
  if (!ctx.leadId) throw new Error("leadId required");
  const { data, error } = await ctx.admin.from("leads").select("*").eq("id", ctx.leadId).single();
  if (error || !data) throw new Error("Lead not found");
  return data as Record<string, string | null>;
}

// ---------------------------------------------------------------------------
// Google Business (Places API New)

async function googleSearch(ctx: Ctx, body: Record<string, unknown>) {
  const key = env("GOOGLE_API_KEY");
  if (!key) return { status: "not_checked", reason: "missing_key" };
  const lead = await loadLead(ctx);
  if (lead.google_place_id && !body.force)
    return { status: "remembered", placeId: lead.google_place_id };

  await guardCost(ctx);
  const query =
    String(body.query ?? "").trim() ||
    [lead.name, lead.address || "Kosovë"].filter(Boolean).join(", ");
  const res = await withTimeout(15000, (signal) =>
    fetch("https://places.googleapis.com/v1/places:searchText", {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.formattedAddress,places.rating,places.userRatingCount,places.nationalPhoneNumber,places.internationalPhoneNumber",
      },
      body: JSON.stringify({
        textQuery: query,
        languageCode: "sq",
        pageSize: 5,
        locationBias: { circle: { center: { latitude: 42.6, longitude: 20.9 }, radius: 50000 } },
      }),
    }),
  );
  const cost = await logCost(ctx, "google", "places_text_search", COST.places_text_search);
  if (!res.ok)
    return {
      status: "failed",
      error: `Google ${res.status}: ${(await res.text()).slice(0, 200)}`,
      cost,
    };

  const data = (await res.json()) as { places?: Record<string, unknown>[] };
  const candidates: GoogleCandidate[] = (data.places ?? []).map((p) => ({
    placeId: String(p.id),
    name: (p.displayName as { text?: string } | undefined)?.text ?? "",
    address: (p.formattedAddress as string) ?? null,
    rating: (p.rating as number) ?? null,
    reviews: (p.userRatingCount as number) ?? null,
    phone: ((p.internationalPhoneNumber ?? p.nationalPhoneNumber) as string) ?? null,
  }));
  if (!candidates.length) return { status: "not_found", candidates, query, cost };

  // Pick automatically only when it's clear: one result, or the phone number matches the lead.
  const leadPhone = digits(lead.phone);
  const byPhone =
    leadPhone.length === 8 ? candidates.filter((c) => digits(c.phone) === leadPhone) : [];
  const autoPick =
    candidates.length === 1
      ? candidates[0].placeId
      : byPhone.length === 1
        ? byPhone[0].placeId
        : null;
  return { status: autoPick ? "picked" : "choose", placeId: autoPick, candidates, query, cost };
}

async function googleDetails(
  ctx: Ctx,
  placeId: string,
): Promise<{ facts: GoogleFacts; cost: number }> {
  const key = env("GOOGLE_API_KEY");
  if (!key) return { facts: { status: "not_checked", error: "missing_key" }, cost: 0 };
  if (!/^[\w-]+$/.test(placeId)) throw new Error("Invalid placeId");
  await guardCost(ctx);
  const res = await withTimeout(15000, (signal) =>
    fetch(`https://places.googleapis.com/v1/places/${placeId}?languageCode=sq`, {
      signal,
      headers: {
        "X-Goog-Api-Key": key,
        "X-Goog-FieldMask":
          "id,displayName,formattedAddress,rating,userRatingCount,photos,regularOpeningHours,websiteUri,nationalPhoneNumber,internationalPhoneNumber,googleMapsUri,businessStatus,primaryType",
      },
    }),
  );
  const cost = await logCost(ctx, "google", "places_details", COST.places_details);
  if (!res.ok) return { facts: { status: "failed", error: `Google ${res.status}` }, cost };
  const p = (await res.json()) as Record<string, unknown>;

  const photos = Array.isArray(p.photos) ? p.photos.length : 0; // the API returns at most 10
  const hasHours = !!p.regularOpeningHours;
  const websiteUri = (p.websiteUri as string) ?? null;
  const phone = ((p.internationalPhoneNumber ?? p.nationalPhoneNumber) as string) ?? null;
  const facts: GoogleFacts = {
    status: "ok",
    placeId,
    name: (p.displayName as { text?: string } | undefined)?.text ?? "",
    address: (p.formattedAddress as string) ?? null,
    rating: (p.rating as number) ?? null,
    reviews: (p.userRatingCount as number) ?? 0,
    photos,
    hasHours,
    websiteUri,
    phone,
    mapsUrl: (p.googleMapsUri as string) ?? null,
    businessStatus: (p.businessStatus as string) ?? null,
    primaryType: (p.primaryType as string) ?? null,
    complete: hasHours && !!phone && !!websiteUri && photos >= 10,
  };
  // Remember the confirmed match so the user is never asked again.
  if (ctx.leadId)
    await ctx.admin.from("leads").update({ google_place_id: placeId }).eq("id", ctx.leadId);
  return { facts, cost };
}

// ---------------------------------------------------------------------------
// Website: PageSpeed (official API) + one homepage request (like a visitor)

const BOOKING =
  /calendly|setmore|booksy|fresha|simplybook|youcanbook|acuityscheduling|treatwell|doctolib|zocdoc|book now|book an appointment|rezervo|rezervim|cakto termin|termin online|appointment/i;
const IG_SKIP = new Set(["p", "reel", "reels", "explore", "accounts", "stories", "tv", "share"]);

async function website(ctx: Ctx, rawUrl: string): Promise<{ facts: WebsiteFacts; cost: number }> {
  const { kind, host } = classifyUrl(rawUrl);
  if (!kind) return { facts: { status: "ok", kind: "none", url: null }, cost: 0 };
  const url = rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`;
  if (kind === "social")
    return { facts: { status: "ok", kind: "social", url, socialHost: host }, cost: 0 };

  const settings = await loadSettings(ctx.admin);
  const key = env("GOOGLE_API_KEY");

  const psi = (async () => {
    try {
      const res = await withTimeout(40000, (signal) =>
        fetch(
          `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=mobile&category=performance${key ? `&key=${key}` : ""}`,
          { signal },
        ),
      );
      if (!res.ok) return { status: "failed" as const };
      const d = await res.json();
      const lh = d.lighthouseResult ?? {};
      const audits = lh.audits ?? {};
      const items: { url?: string }[] = audits["network-requests"]?.details?.items ?? [];
      return {
        status: "ok" as const,
        speed:
          lh.categories?.performance?.score != null
            ? Math.round(lh.categories.performance.score * 100)
            : null,
        lcpSeconds: audits["largest-contentful-paint"]?.numericValue
          ? Math.round(audits["largest-contentful-paint"].numericValue / 100) / 10
          : null,
        mobileFriendly: audits.viewport ? audits.viewport.score === 1 : null,
        pixel: items.length
          ? items.some((i) => /connect\.facebook\.net\/.*fbevents\.js/.test(i.url ?? ""))
          : null,
      };
    } catch {
      return { status: "failed" as const };
    }
  })();

  const html = (async () => {
    if (!settings.checks.read_homepage) return { status: "not_checked" as const };
    try {
      const res = await withTimeout(12000, (signal) =>
        fetchPublic(url, {
          signal,
          headers: { "User-Agent": "Mozilla/5.0 (compatible; EBStaffHub/1.0)" },
        }),
      );
      if (!res.ok) return { status: "failed" as const, reachable: false };
      const text = (await res.text()).slice(0, 2_000_000);
      const handles = new Set<string>();
      for (const m of text.matchAll(/instagram\.com\/([A-Za-z0-9._]{2,30})/gi)) {
        const h = m[1].replace(/\.$/, "").toLowerCase();
        if (!IG_SKIP.has(h)) handles.add(h);
      }
      return {
        status: "ok" as const,
        reachable: true,
        contact: {
          call: /href=["']tel:/i.test(text),
          whatsapp: /wa\.me\/|api\.whatsapp\.com|whatsapp:\/\/|web\.whatsapp\.com/i.test(text),
          booking: BOOKING.test(text),
          form: /<form[\s>]/i.test(text),
        },
        pixel: /fbq\(\s*['"]init|connect\.facebook\.net\/[^"']*fbevents\.js/i.test(text),
        handles: [...handles].slice(0, 5),
      };
    } catch {
      return { status: "failed" as const, reachable: false };
    }
  })();

  const [p, h] = await Promise.all([psi, html]);
  const pixel =
    h.status === "ok" && h.pixel
      ? true
      : p.status === "ok" && p.pixel != null
        ? p.pixel
        : h.status === "ok"
          ? false
          : null;
  return {
    facts: {
      status: p.status === "ok" || h.status === "ok" ? "ok" : "failed",
      kind: "own",
      url,
      reachable: h.status === "ok" ? true : h.status === "failed" ? false : null,
      speed: p.status === "ok" ? p.speed : null,
      lcpSeconds: p.status === "ok" ? p.lcpSeconds : null,
      mobileFriendly: p.status === "ok" ? p.mobileFriendly : null,
      pixel,
      contact: h.status === "ok" ? h.contact : null,
      instagramHandles: h.status === "ok" ? h.handles : [],
      psiStatus: p.status,
      htmlStatus: h.status,
    },
    cost: 0,
  };
}

// ---------------------------------------------------------------------------
// Instagram (Graph API Business Discovery through our account)

async function instagram(
  ctx: Ctx,
  rawHandle: string,
): Promise<{ facts: InstagramFacts; cost: number }> {
  const token = env("META_ACCESS_TOKEN");
  const igId = env("META_IG_USER_ID");
  const handle = rawHandle.replace(/^@/, "").trim().toLowerCase();
  if (!token || !igId)
    return { facts: { status: "not_checked", handle, error: "missing_key" }, cost: 0 };
  if (!/^[a-z0-9._]{1,30}$/.test(handle))
    return { facts: { status: "not_checked", error: "invalid_handle" }, cost: 0 };

  const version = env("META_GRAPH_VERSION") || "v23.0";
  const fields = `business_discovery.username(${handle}){username,followers_count,media_count,media.limit(12){timestamp,like_count,comments_count}}`;
  const res = await withTimeout(15000, (signal) =>
    fetch(
      `https://graph.facebook.com/${version}/${igId}?fields=${encodeURIComponent(fields)}&access_token=${token}`,
      { signal },
    ),
  ).catch(() => {
    // Network errors can contain the full URL, which includes the token.
    throw new Error("Instagram request failed");
  });
  const d = await res.json();
  if (!res.ok) {
    // Error 110 / "not a business account" style answers mean the account exists but isn't Business/Creator.
    const msg = String(d?.error?.message ?? "");
    const notBusiness =
      d?.error?.code === 110 || /business|creator|cannot be found|does not exist/i.test(msg);
    return {
      facts: { status: notBusiness ? "not_business" : "failed", handle, error: msg.slice(0, 200) },
      cost: 0,
    };
  }
  const bd = d.business_discovery ?? {};
  const media: { timestamp: string; like_count?: number; comments_count?: number }[] =
    bd.media?.data ?? [];
  const followers: number | null = bd.followers_count ?? null;
  const since = Date.now() - 30 * 86_400_000;
  const avg = media.length
    ? media.reduce((a, m) => a + (m.like_count ?? 0) + (m.comments_count ?? 0), 0) / media.length
    : null;
  if (ctx.leadId)
    await ctx.admin.from("leads").update({ instagram_handle: handle }).eq("id", ctx.leadId);
  return {
    facts: {
      status: "ok",
      handle,
      followers,
      mediaCount: bd.media_count ?? null,
      postsLast30: media.filter((m) => new Date(m.timestamp).getTime() >= since).length,
      lastPostAt: media[0]?.timestamp ?? null,
      engagement: followers && avg != null ? Math.round((avg / followers) * 10000) / 100 : null,
    },
    cost: 0,
  };
}

// ---------------------------------------------------------------------------
// Settings

async function loadSettings(admin: SupabaseClient): Promise<ScoringConfig> {
  const { data } = await admin.from("scoring_settings").select("config").eq("id", 1).maybeSingle();
  return withDefaults((data?.config ?? null) as Partial<ScoringConfig> | null);
}

// ---------------------------------------------------------------------------
// The pitch (Claude). Only collected facts; services and prices from our catalog.

const PITCH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["services", "whatsapp", "call_opener", "objections"],
  properties: {
    services: {
      type: "array",
      minItems: 1,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["service_id", "reason", "fact_ids"],
        properties: {
          service_id: { type: "string", enum: SERVICES.map((s) => s.id) },
          reason: { type: "string" },
          fact_ids: { type: "array", items: { type: "string" } },
        },
      },
    },
    whatsapp: { type: "string" },
    call_opener: { type: "string" },
    objections: {
      type: "array",
      minItems: 2,
      maxItems: 2,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["objection", "answer"],
        properties: { objection: { type: "string" }, answer: { type: "string" } },
      },
    },
  },
};

async function pitch(ctx: Ctx, body: Record<string, unknown>) {
  const key = env("ANTHROPIC_API_KEY");
  const lead = await loadLead(ctx);
  const facts = body.facts as LeadFacts;
  const lang = body.lang === "en" ? "en" : "sq";
  // Free mode: no Claude key (or asked for it) → pitch written by rules in code, cost 0.
  if (!key || body.mode === "free") {
    const rules = computeScore(facts, await loadSettings(ctx.admin)).rules;
    return templatePitch({ facts, rules, businessName: String(lead.name ?? ""), lang });
  }
  await guardCost(ctx);
  const list = factList(facts);
  if (!list.length) return { status: "not_checked", reason: "no_facts" };
  const score = computeScore(facts, await loadSettings(ctx.admin));
  const weaknesses = score.rules
    .filter((r) => r.side === "need" && r.state === "fired")
    .map((r) => `${r.label} (${r.detail ?? ""})`);

  const catalog = SERVICES.map((s) => ({
    id: s.id,
    name: s.name,
    price_eur: s.price,
    billing: s.billing,
    description: s.description,
    includes: s.includes,
    note: s.note ?? null,
    replaces: s.replaces ?? null,
  }));

  const system = [
    "You write short sales notes for EB Services, a digital marketing agency in Kosovo (websites, Google Maps profiles, Facebook page setup, Meta Ads, social media design, AI chatbot, CRM integration).",
    "Use ONLY the facts provided. Never invent numbers, competitors, reviews, or anything not in the facts. If a fact is missing, don't mention it.",
    "Recommend 1–3 services from the catalog that would bring this business the most new clients. Each reason must be one or two sentences tied to specific facts, and list the ids of those facts in fact_ids.",
    "Do not write prices; they are added from the catalog by our system.",
    "WhatsApp opener: friendly, 2–4 sentences, mention one concrete fact, end with a simple question. Call opener: what to say in the first 30 seconds of a call.",
    "Objections: the 2 most likely for this business, each with a short, honest answer.",
    lang === "sq"
      ? "Write everything in Albanian (correct spelling with ë and ç), informal but respectful (ju)."
      : "Write everything in English.",
  ].join("\n");

  const userMsg = JSON.stringify({
    business: { name: lead.name, industry: lead.industry, city_or_address: lead.address },
    facts: list,
    weaknesses_found_by_our_rules: weaknesses,
    catalog,
    terms: TERMS,
  });

  const client = new Anthropic({ apiKey: key });
  const res = await client.beta.messages.create({
    model: CLAUDE_MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium", format: { type: "json_schema", schema: PITCH_SCHEMA } },
    system,
    messages: [{ role: "user", content: userMsg }],
  } as never);

  const usage = (res as { usage?: { input_tokens?: number; output_tokens?: number } }).usage ?? {};
  const cost = await logCost(
    ctx,
    "anthropic",
    CLAUDE_MODEL,
    ((usage.input_tokens ?? 0) * COST.claude_input_per_mtok +
      (usage.output_tokens ?? 0) * COST.claude_output_per_mtok) /
      1_000_000,
  );
  if ((res as { stop_reason?: string }).stop_reason === "refusal")
    return { status: "failed", reason: "refusal", cost };

  const text = ((res as { content: { type: string; text?: string }[] }).content ?? [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("");
  let out: {
    services: { service_id: string; reason: string; fact_ids: string[] }[];
    whatsapp: string;
    call_opener: string;
    objections: { objection: string; answer: string }[];
  };
  try {
    out = JSON.parse(text);
  } catch {
    return { status: "failed", reason: "bad_json", cost };
  }

  // Guards: only catalog services, only real fact ids; drop anything unsupported.
  const factIds = new Set(list.map((f) => f.id));
  const services = (out.services ?? [])
    .map((s) => ({ ...s, fact_ids: (s.fact_ids ?? []).filter((id) => factIds.has(id)) }))
    .filter((s) => serviceById(s.service_id) && s.fact_ids.length > 0)
    .slice(0, 3);

  // Package with catalog prices (Facebook free with any monthly service; bundles replace parts).
  let ids = services.map((s) => s.service_id);
  if (ids.includes("chatbot") && ids.includes("crm"))
    ids = ids.filter((i) => i !== "chatbot" && i !== "crm").concat("chatbot_crm");
  const hasMonthly = ids.some((i) => serviceById(i)?.billing === "monthly");
  const pkg = ids.map((i) => {
    const s = serviceById(i)!;
    const free = i === "facebook" && hasMonthly;
    return { service_id: i, name: s.name, billing: s.billing, price: free ? 0 : s.price, free };
  });
  return {
    status: "ok",
    lang,
    services: services.map((s) => ({ ...s, name: serviceById(s.service_id)!.name })),
    package: {
      items: pkg,
      oneTime: pkg.filter((p) => p.billing !== "monthly").reduce((a, p) => a + p.price, 0),
      monthly: pkg.filter((p) => p.billing === "monthly").reduce((a, p) => a + p.price, 0),
    },
    whatsapp: out.whatsapp,
    call_opener: out.call_opener,
    objections: (out.objections ?? []).slice(0, 2),
    dropped: (out.services ?? []).length - services.length,
    cost,
  };
}

// ---------------------------------------------------------------------------
// Save: the score is recomputed here from the facts and the saved settings.

async function save(ctx: Ctx, body: Record<string, unknown>) {
  if (!ctx.leadId) throw new Error("leadId required");
  const facts = body.facts as LeadFacts;
  const settings = await loadSettings(ctx.admin);
  const result = computeScore(facts, settings);
  const cost = Number(body.costUsd ?? 0) || 0;
  const { data, error } = await ctx.admin
    .from("lead_analyses")
    .insert({
      lead_id: ctx.leadId,
      created_by: ctx.userId,
      lang: body.lang === "en" ? "en" : "sq",
      facts,
      rules: result.rules,
      need_score: result.need,
      fit_score: result.fit,
      score: result.score,
      tier: result.tier,
      coverage: { ...result.coverage, lowConfidence: result.lowConfidence, closed: result.closed },
      pitch: body.pitch ?? null,
      cost_usd: Math.round(cost * 10000) / 10000,
    })
    .select("*")
    .single();
  if (error) throw error;
  await ctx.admin
    .from("leads")
    .update({
      lead_score: result.score,
      lead_tier: result.tier,
      scored_at: new Date().toISOString(),
    })
    .eq("id", ctx.leadId);
  return { analysis: data };
}
