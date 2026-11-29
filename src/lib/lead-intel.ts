/**
 * Browser side of Lead Score: calls the `lead-intel` Edge Function one step at a time,
 * so the step list is live and the user can pick a Google match / confirm an Instagram
 * handle in between. Keys never reach the browser.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

/** The Lead Score tables are not in the generated types until the migration runs. */
export const db = supabase as unknown as SupabaseClient;
import {
  EMPTY_FACTS,
  classifyUrl,
  detectNiche,
  type GoogleCandidate,
  type GoogleFacts,
  type InstagramFacts,
  type LeadFacts,
  type MetaAds,
  type WebsiteFacts,
} from "../../supabase/functions/_shared/facts.ts";
import {
  computeScore,
  withDefaults,
  type ScoringConfig,
} from "../../supabase/functions/_shared/scoring.ts";

export * from "../../supabase/functions/_shared/facts.ts";
export * from "../../supabase/functions/_shared/scoring.ts";

export type StepId = "google" | "website" | "instagram" | "score" | "pitch";
export type StepState = "pending" | "running" | "done" | "skipped" | "failed" | "waiting";
export interface Step {
  id: StepId;
  label: string;
  state: StepState;
  note?: string;
}

export interface PitchResult {
  status: "ok" | "failed" | "not_checked";
  reason?: string;
  lang?: "sq" | "en";
  services?: { service_id: string; name: string; reason: string; fact_ids: string[] }[];
  package?: {
    items: { service_id: string; name: string; billing: string; price: number; free: boolean }[];
    oneTime: number;
    monthly: number;
  };
  whatsapp?: string;
  call_opener?: string;
  objections?: { objection: string; answer: string }[];
  /** "template" = written by rules in code (free). */
  source?: "claude" | "template";
  dropped?: number;
  cost?: number;
}

export interface Analysis {
  id: string;
  lead_id: string;
  created_at: string;
  expires_at: string;
  lang: string;
  facts: LeadFacts;
  rules: unknown;
  need_score: number | null;
  fit_score: number | null;
  score: number | null;
  tier: string | null;
  coverage: unknown;
  pitch: PitchResult | null;
  cost_usd: number;
}

export interface LeadLite {
  id: string;
  name: string;
  phone: string | null;
  website: string | null;
  industry: string | null;
  address: string | null;
  google_place_id?: string | null;
  instagram_handle?: string | null;
  meta_ads?: MetaAds | null;
}

export class NotSetUpError extends Error {
  constructor() {
    super("Lead Score is not set up yet");
  }
}

/** Calls one action of the Edge Function. */
export async function intel<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke("lead-intel", {
    body: { action, ...body },
  });
  if (error) {
    const status = (error as { context?: { status?: number } }).context?.status;
    if (status === 404 || /Failed to send a request|not found/i.test(error.message))
      throw new NotSetUpError();
    let message = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx && typeof ctx.json === "function") {
        const j = await ctx.json();
        message = j.message ?? message;
        if (j.error === "cost_cap") message = `Kufiri mujor i kostos u arrit. ${j.message ?? ""}`;
      }
    } catch {
      /* keep original message */
    }
    throw new Error(message);
  }
  return data as T;
}

export interface IntelStatus {
  google: boolean;
  instagram: boolean;
  claude: boolean;
  /** "free" = pitch written by rules in code (no Claude key). */
  pitch?: "claude" | "free";
  monthSpend: number;
  monthCap: number;
}

export async function loadSettings(): Promise<ScoringConfig> {
  const { data } = await db.from("scoring_settings").select("config").eq("id", 1).maybeSingle();
  return withDefaults(
    ((data as { config?: Partial<ScoringConfig> } | null)?.config ??
      null) as Partial<ScoringConfig> | null,
  );
}

export async function latestAnalysis(leadId: string): Promise<Analysis | null> {
  const { data, error } = await db
    .from("lead_analyses")
    .select("*")
    .eq("lead_id", leadId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) {
    // Table missing = migration not applied yet.
    if (/does not exist|schema cache|PGRST205|42P01/i.test(`${error.code} ${error.message}`))
      throw new NotSetUpError();
    throw error;
  }
  return (data as Analysis | null) ?? null;
}

export const isFresh = (a: Analysis | null) => !!a && new Date(a.expires_at).getTime() > Date.now();

/** Default pitch language: English for leads whose phone isn't Kosovo. */
export function defaultLang(lead: LeadLite): "sq" | "en" {
  const d = (lead.phone ?? "").replace(/[^\d+]/g, "");
  if (!d) return "sq";
  if (d.startsWith("+") && !d.startsWith("+383")) return "en";
  if (d.startsWith("00") && !d.startsWith("00383")) return "en";
  return "sq";
}

// ---------------------------------------------------------------------------
// The run

export interface RunHooks {
  onSteps: (steps: Step[]) => void;
  onFacts: (facts: LeadFacts) => void;
  /** Ask the user to pick a Google match. Resolve with a placeId, or null for "none of these". */
  pickGoogle?: (candidates: GoogleCandidate[], query: string) => Promise<string | null>;
  /** Ask the user to confirm an Instagram handle. Resolve with a handle, "none" (no account) or null (skip). */
  confirmInstagram?: (suggestions: string[]) => Promise<string | "none" | null>;
}

export interface RunOptions {
  lead: LeadLite;
  lang: "sq" | "en";
  withPitch: boolean;
  /** Batch mode: never ask; skip what needs a human decision. */
  interactive: boolean;
}

export interface RunResult {
  facts: LeadFacts;
  pitch: PitchResult | null;
  cost: number;
  analysis: Analysis | null;
  needsGooglePick: boolean;
}

const LABELS: Record<StepId, string> = {
  google: "Google",
  website: "Website",
  instagram: "Instagram",
  score: "Pikët",
  pitch: "Pitch",
};

export async function runAnalysis(opts: RunOptions, hooks: RunHooks): Promise<RunResult> {
  const { lead } = opts;
  const steps: Step[] = (["google", "website", "instagram", "score", "pitch"] as StepId[])
    .filter((id) => id !== "pitch" || opts.withPitch)
    .map((id) => ({ id, label: LABELS[id], state: "pending" }));
  const set = (id: StepId, state: StepState, note?: string) => {
    const s = steps.find((x) => x.id === id);
    if (s) {
      s.state = state;
      s.note = note;
    }
    hooks.onSteps(steps.map((x) => ({ ...x })));
  };
  hooks.onSteps(steps.map((x) => ({ ...x })));

  const facts: LeadFacts = {
    ...EMPTY_FACTS,
    metaAds: lead.meta_ads ?? "nuk_dihet",
    nicheId: detectNiche(lead.industry),
  };
  let cost = 0;
  let needsGooglePick = false;
  const publish = () => hooks.onFacts({ ...facts });

  // --- Website from the lead can start right away, in parallel with Google.
  const leadSite = lead.website?.trim() || null;
  let websiteDone: Promise<void> | null = null;
  const runWebsite = (url: string) =>
    intel<{ facts: WebsiteFacts; cost: number }>("website", { leadId: lead.id, url })
      .then((r) => {
        facts.website = r.facts;
        cost += r.cost ?? 0;
        set("website", r.facts.status === "failed" ? "failed" : "done", websiteNote(r.facts));
        publish();
      })
      .catch((e) => {
        if (e instanceof NotSetUpError) throw e;
        facts.website = { status: "failed", error: String(e.message ?? e) };
        set("website", "failed", "nuk u kontrollua");
      });

  if (leadSite) {
    set("website", "running");
    websiteDone = runWebsite(leadSite);
  }

  // --- Google
  set("google", "running");
  try {
    const s = await intel<{
      status: string;
      placeId?: string | null;
      candidates?: GoogleCandidate[];
      query?: string;
      cost?: number;
      reason?: string;
      error?: string;
    }>("google_search", { leadId: lead.id });
    cost += s.cost ?? 0;
    let placeId: string | null = s.placeId ?? null;
    if (s.status === "choose") {
      if (opts.interactive && hooks.pickGoogle) {
        set("google", "waiting", "Zgjidhni biznesin e saktë");
        placeId = await hooks.pickGoogle(s.candidates ?? [], s.query ?? "");
        set("google", "running");
      } else {
        needsGooglePick = true;
      }
    }
    if (s.status === "not_checked") {
      facts.google = { status: "not_checked", error: s.reason };
      set("google", "skipped", "nuk u kontrollua (mungon çelësi)");
    } else if (s.status === "failed") {
      facts.google = { status: "failed", error: s.error };
      set("google", "failed", "nuk u kontrollua");
    } else if (placeId) {
      const d = await intel<{ facts: GoogleFacts; cost: number }>("google_details", {
        leadId: lead.id,
        placeId,
      });
      cost += d.cost ?? 0;
      facts.google = d.facts;
      if (!facts.nicheId || facts.nicheId === "other")
        facts.nicheId = detectNiche(lead.industry, d.facts.primaryType) ?? facts.nicheId;
      set("google", d.facts.status === "ok" ? "done" : "failed", googleNote(d.facts));
    } else if (s.status === "not_found" || (s.status === "choose" && opts.interactive)) {
      facts.google = { status: "not_found" };
      set("google", "done", "Nuk u gjet në Google Maps");
    } else {
      facts.google = { status: "not_checked" };
      set("google", "skipped", "duhet zgjedhur biznesi (hapeni lead-in)");
    }
  } catch (e) {
    if (e instanceof NotSetUpError) throw e;
    facts.google = { status: "failed", error: String((e as Error).message) };
    set("google", "failed", "nuk u kontrollua");
  }
  publish();

  // --- Website from Google if the lead had none
  if (!websiteDone) {
    const fromGoogle = facts.google.status === "ok" ? facts.google.websiteUri : null;
    if (fromGoogle) {
      set("website", "running");
      websiteDone = runWebsite(fromGoogle);
    } else if (facts.google.status === "ok") {
      // Google profile checked and no website anywhere: confirmed "no website".
      facts.website = { status: "ok", kind: "none", url: null };
      set("website", "done", "Nuk ka website");
    } else {
      facts.website = { status: "not_checked" };
      set("website", "skipped", "nuk u kontrollua");
    }
  }
  if (websiteDone) await websiteDone;
  publish();

  // --- Instagram
  set("instagram", "running");
  let handle: string | "none" | null = lead.instagram_handle?.trim() || null;
  if (!handle) {
    const suggestions = facts.website.instagramHandles ?? [];
    if (opts.interactive && hooks.confirmInstagram) {
      set("instagram", "waiting", "Konfirmoni Instagram-in");
      handle = await hooks.confirmInstagram(suggestions);
      set("instagram", "running");
    } else if (suggestions.length === 1) {
      handle = suggestions[0];
    }
  }
  if (handle === "none") {
    facts.instagram = { status: "no_account" };
    set("instagram", "done", "Nuk ka Instagram");
  } else if (!handle) {
    facts.instagram = { status: "not_checked" };
    set("instagram", "skipped", "nuk u kontrollua");
  } else {
    try {
      const r = await intel<{ facts: InstagramFacts }>("instagram", { leadId: lead.id, handle });
      facts.instagram = r.facts;
      set(
        "instagram",
        r.facts.status === "ok"
          ? "done"
          : r.facts.status === "not_business"
            ? "done"
            : r.facts.status === "not_checked"
              ? "skipped"
              : "failed",
        instagramNote(r.facts),
      );
    } catch (e) {
      if (e instanceof NotSetUpError) throw e;
      facts.instagram = { status: "failed", handle, error: String((e as Error).message) };
      set("instagram", "failed", "nuk u kontrollua");
    }
  }
  publish();

  // --- Score (in code)
  set("score", "running");
  const settings = await loadSettings();
  const score = computeScore(facts, settings);
  set("score", "done", score.score != null ? `${score.score}/100` : "Pa të dhëna të mjaftueshme");

  // --- Pitch
  let pitch: PitchResult | null = null;
  if (opts.withPitch) {
    set("pitch", "running");
    try {
      pitch = await intel<PitchResult>("pitch", { leadId: lead.id, facts, lang: opts.lang });
      cost += pitch.cost ?? 0;
      set(
        "pitch",
        pitch.status === "ok" ? "done" : pitch.status === "not_checked" ? "skipped" : "failed",
        pitch.status === "ok"
          ? undefined
          : pitch.reason === "missing_key"
            ? "mungon çelësi i Claude"
            : "nuk u shkrua",
      );
    } catch (e) {
      if (e instanceof NotSetUpError) throw e;
      pitch = { status: "failed", reason: String((e as Error).message) };
      set("pitch", "failed", String((e as Error).message));
    }
  }

  const saved = await intel<{ analysis: Analysis }>("save", {
    leadId: lead.id,
    facts,
    pitch,
    lang: opts.lang,
    costUsd: cost,
  });
  return { facts, pitch, cost, analysis: saved.analysis, needsGooglePick };
}

function googleNote(g: GoogleFacts) {
  if (g.status !== "ok") return "nuk u kontrollua";
  return `${g.rating ?? "–"}★ · ${g.reviews ?? 0} recensione`;
}
function websiteNote(w: WebsiteFacts) {
  if (w.kind === "none") return "Nuk ka website";
  if (w.kind === "social") return `Vetëm ${w.socialHost}`;
  if (w.speed != null) return `Shpejtësia ${w.speed}/100`;
  return w.status === "failed" ? "nuk u hap" : "u kontrollua";
}
function instagramNote(i: InstagramFacts) {
  if (i.status === "ok") return `@${i.handle} · ${i.followers ?? 0} ndjekës`;
  if (i.status === "not_business") return "Jo llogari biznesi";
  if (i.status === "not_checked")
    return i.error === "missing_key" ? "mungon çelësi" : "nuk u kontrollua";
  return "nuk u kontrollua";
}

export { classifyUrl };
