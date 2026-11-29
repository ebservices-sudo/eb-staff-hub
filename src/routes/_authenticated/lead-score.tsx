import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { FEATURES } from "@/lib/features";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Loader2, Play, RotateCcw, Save, Sparkles, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PageHeader, Panel } from "@/components/page";
import { ScoreBadge } from "@/components/score-badge";
import { useRole } from "@/lib/use-role";
import {
  DEFAULT_SCORING,
  NotSetUpError,
  computeScore,
  db,
  defaultLang,
  intel,
  loadSettings,
  runAnalysis,
  withDefaults,
  type Analysis,
  type IntelStatus,
  type LeadLite,
  type ScoringConfig,
} from "@/lib/lead-intel";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/lead-score")({
  beforeLoad: () => {
    if (!FEATURES.leadScore) throw redirect({ to: "/leads" });
  },
  head: () => ({ meta: [{ title: "Pikët e lead-it · EB Staff Hub" }] }),
  component: LeadScoreSettings,
});

/** Labels for every tunable number. "_below"/"_min"/"_days"… are thresholds, the rest are points. */
const LABELS: Record<string, string> = {
  no_website: "Nuk ka website",
  social_only_website: "Website-i është vetëm lidhje sociale",
  slow_mobile: "Website shumë i ngadaltë në telefon",
  slow_mobile_below: "…kur PageSpeed është nën",
  medium_mobile: "Website mesatarisht i ngadaltë",
  medium_mobile_below: "…kur PageSpeed është nën",
  no_contact_button: "Pa buton thirrjeje/WhatsApp/rezervimi",
  no_pixel: "Pa Meta Pixel",
  few_reviews: "Pak recensione në Google",
  few_reviews_below: "…kur janë më pak se",
  low_rating: "Vlerësim i ulët në Google",
  low_rating_below: "…kur vlerësimi është nën",
  incomplete_google: "Profil jo i plotë në Google",
  no_instagram_business: "Pa Instagram biznesi",
  stale_instagram: "Instagram i lënë pas dore",
  stale_instagram_days: "…kur postimi i fundit është para më shumë se (ditë)",
  few_posts: "Pak postime",
  few_posts_per_month: "…kur postojnë më pak se (në muaj)",
  low_engagement: "Engagement i ulët",
  low_engagement_below: "…kur engagement është nën (%)",
  no_meta_ads: "Nuk bën reklama në Meta",
  core_niche: "Fusha kryesore (dentar, estetik, poliklinikë)",
  other_niche: "Fushë tjetër që na intereson",
  reviews_high: "Shumë recensione",
  reviews_high_min: "…të paktën",
  reviews_mid: "Mjaft recensione",
  reviews_mid_min: "…të paktën",
  reviews_low: "Disa recensione",
  reviews_low_min: "…të paktën",
  top_rating: "Vlerësim shumë i mirë",
  top_rating_min: "…të paktën",
  several_locations: "Disa lokacione",
  ig_big: "Instagram i madh",
  ig_big_min: "…të paktën ndjekës",
  ig_mid: "Instagram mesatar",
  ig_mid_min: "…të paktën ndjekës",
  runs_ads: "Bën reklama (ka buxhet)",
  own_domain: "Ka website të vetin",
  complete_google: "Profil i plotë në Google",
};
const isThreshold = (k: string) => /_(below|min|days|per_month)$/.test(k);

const COST_PER_LEAD_BATCH = 0.06; // Google search + details; the pitch is written when you open the lead.

function LeadScoreSettings() {
  const qc = useQueryClient();
  const { isOwner } = useRole();
  const saved = useQuery({ queryKey: ["scoring-settings"], queryFn: loadSettings });
  const [cfg, setCfg] = useState<ScoringConfig>(DEFAULT_SCORING);
  useEffect(() => {
    if (saved.data) setCfg(saved.data);
  }, [saved.data]);

  const status = useQuery({
    queryKey: ["intel-status"],
    retry: false,
    queryFn: () => intel<IntelStatus>("status"),
  });
  const notSetUp = status.error instanceof NotSetUpError;

  // Latest analysis per lead, for the live preview.
  const analyses = useQuery({
    queryKey: ["lead-analyses", "latest"],
    retry: false,
    queryFn: async () => {
      const { data, error } = await db
        .from("lead_analyses")
        .select("id,lead_id,created_at,facts,score,tier,leads(name)")
        .order("created_at", { ascending: false })
        .limit(500);
      if (error) throw error;
      const seen = new Set<string>();
      return (
        (data ?? []) as unknown as (Analysis & { leads?: { name?: string } | null })[]
      ).filter((a) => (seen.has(a.lead_id) ? false : (seen.add(a.lead_id), true)));
    },
  });

  const preview = useMemo(() => {
    const rows = (analyses.data ?? []).map((a) => {
      const before = computeScore(a.facts, saved.data);
      const after = computeScore(a.facts, cfg);
      return { a, before, after };
    });
    const count = (k: "before" | "after", t: string) => rows.filter((r) => r[k].tier === t).length;
    return {
      rows: rows.sort((x, y) => (y.after.score ?? -1) - (x.after.score ?? -1)),
      tiers: (["hot", "warm", "cold"] as const).map((t) => ({
        t,
        before: count("before", t),
        after: count("after", t),
      })),
      changed: rows.filter((r) => r.before.tier !== r.after.tier).length,
    };
  }, [analyses.data, cfg, saved.data]);

  const save = useMutation({
    mutationFn: async () => {
      const { data: u } = await db.auth.getUser();
      const { error } = await db
        .from("scoring_settings")
        .update({
          config: cfg,
          updated_by: u.user?.id ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["scoring-settings"] });
      toast.success(
        "Cilësimet u ruajtën. Shtypni 'Rillogarit' që të ndryshojnë edhe pikët në listë.",
      );
    },
    onError: () => toast.error("Nuk u ruajt (vetëm pronarët mund t'i ndryshojnë)."),
  });

  const recompute = useMutation({
    mutationFn: async () => {
      let n = 0;
      for (const r of preview.rows) {
        const { error } = await db
          .from("leads")
          .update({ lead_score: r.after.score, lead_tier: r.after.tier })
          .eq("id", r.a.lead_id);
        if (!error) n++;
      }
      return n;
    },
    onSuccess: (n) => {
      qc.invalidateQueries({ queryKey: ["leads"] });
      toast.success(`Pikët u rillogaritën për ${n} lead-e (pa kosto API).`);
    },
  });

  const setNum = (side: "need" | "fit", k: string, v: string) =>
    setCfg((c) => ({ ...c, [side]: { ...c[side], [k]: Number(v.replace(",", ".")) || 0 } }));
  const setCombine = (k: keyof ScoringConfig["combine"], v: string) =>
    setCfg((c) => ({ ...c, combine: { ...c.combine, [k]: Number(v.replace(",", ".")) || 0 } }));
  const dirty =
    JSON.stringify(withDefaults(cfg)) !==
    JSON.stringify(withDefaults(saved.data ?? DEFAULT_SCORING));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        kicker="Administrimi"
        title="Pikët e lead-it"
        description="Si llogaritet Lead Score: NEED (sa mund t'i ndihmojmë) × FIT (sa i përshtatshëm është për ne). Çdo rregull dhe çdo prag ndryshohet këtu."
        actions={
          isOwner && !notSetUp ? (
            <>
              <Button variant="outline" onClick={() => setCfg(DEFAULT_SCORING)}>
                <RotateCcw /> Vlerat fillestare
              </Button>
              <Button onClick={() => save.mutate()} disabled={!dirty || save.isPending}>
                <Save /> Ruaj
              </Button>
            </>
          ) : undefined
        }
      />

      {notSetUp && (
        <div className="mb-5 rounded-xl border border-dashed bg-card/60 p-4 text-sm">
          Lead Score nuk është aktivizuar ende në server. Vlerat më poshtë janë ato fillestare dhe
          nuk mund të ruhen ende.
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          {(["need", "fit"] as const).map((side) => (
            <Panel
              key={side}
              title={
                side === "need"
                  ? "NEED · sa mund t'i ndihmojmë (pikë për çdo dobësi)"
                  : "FIT · sa i përshtatshëm është për ne"
              }
              bodyClassName="divide-y"
            >
              {Object.keys(DEFAULT_SCORING[side]).map((k) => (
                <label
                  key={k}
                  className={cn(
                    "flex items-center justify-between gap-3 px-4 py-2 text-sm",
                    isThreshold(k) && "bg-muted/40 pl-8 text-muted-foreground",
                  )}
                >
                  <span>{LABELS[k] ?? k}</span>
                  <span className="flex items-center gap-1.5">
                    <Input
                      inputMode="decimal"
                      disabled={!isOwner || notSetUp}
                      value={String(cfg[side][k] ?? "")}
                      onChange={(e) => setNum(side, k, e.target.value)}
                      className="h-8 w-20 text-right tabular-nums"
                    />
                    <span className="w-8 text-xs text-muted-foreground">
                      {isThreshold(k) ? "" : "pikë"}
                    </span>
                  </span>
                </label>
              ))}
            </Panel>
          ))}

          <Panel title="Kombinimi dhe pragjet" bodyClassName="divide-y">
            {(
              [
                ["need_weight", "Pesha e NEED"],
                ["fit_weight", "Pesha e FIT"],
                ["hot", "Hot nga (pikë)"],
                ["warm", "Warm nga (pikë)"],
                ["fit_min_for_hot", "FIT minimal që të jetë Hot"],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="flex items-center justify-between gap-3 px-4 py-2 text-sm">
                <span>{label}</span>
                <Input
                  inputMode="decimal"
                  disabled={!isOwner || notSetUp}
                  value={String(cfg.combine[k])}
                  onChange={(e) => setCombine(k, e.target.value)}
                  className="h-8 w-20 text-right tabular-nums"
                />
              </label>
            ))}
            <label className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
              <span>
                Lexo faqen kryesore të website-it (për butonat e kontaktit/rezervimit)
                <span className="block text-xs text-muted-foreground">
                  Një kërkesë, si një vizitor. Pa këtë, kontakti/rezervimi del "nuk u kontrollua".
                </span>
              </span>
              <Switch
                disabled={!isOwner || notSetUp}
                checked={cfg.checks.read_homepage}
                onCheckedChange={(v) =>
                  setCfg((c) => ({ ...c, checks: { ...c.checks, read_homepage: v } }))
                }
              />
            </label>
          </Panel>
        </div>

        <div className="space-y-5">
          <Panel title="Si ndikon ndryshimi (lead-et e analizuara)" bodyClassName="p-4 text-sm">
            {analyses.error ? (
              <p className="text-muted-foreground">Ende pa analiza.</p>
            ) : (
              <>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {preview.tiers.map(({ t, before, after }) => (
                    <div key={t} className="rounded-lg border p-2">
                      <div className="text-xs uppercase text-muted-foreground">{t}</div>
                      <div className="text-xl font-bold tabular-nums">{after}</div>
                      {before !== after && (
                        <div className="text-xs text-muted-foreground">më parë {before}</div>
                      )}
                    </div>
                  ))}
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {preview.changed} lead-e ndryshojnë grupin me këto vlera.
                </p>
                <ul className="mt-3 max-h-72 space-y-1 overflow-y-auto">
                  {preview.rows.slice(0, 30).map((r) => (
                    <li key={r.a.lead_id} className="flex items-center justify-between gap-2">
                      <Link
                        to="/leads/$id"
                        params={{ id: r.a.lead_id }}
                        className="truncate hover:underline"
                      >
                        {r.a.leads?.name ?? "Lead"}
                      </Link>
                      <ScoreBadge score={r.after.score} tier={r.after.tier} />
                    </li>
                  ))}
                </ul>
                {isOwner && (
                  <Button
                    variant="outline"
                    className="mt-3 w-full"
                    disabled={recompute.isPending || dirty || !preview.rows.length}
                    onClick={() => recompute.mutate()}
                    title={dirty ? "Ruajini cilësimet më parë" : undefined}
                  >
                    {recompute.isPending ? <Loader2 className="animate-spin" /> : <RotateCcw />}{" "}
                    Rillogarit pikët në listë
                  </Button>
                )}
              </>
            )}
          </Panel>

          {isOwner && !notSetUp && <BatchAnalyze status={status.data} />}

          {status.data && (
            <Panel title="Kostot e API-ve këtë muaj" bodyClassName="p-4 text-sm">
              <div className="flex justify-between">
                <span>Shpenzuar</span>
                <span className="font-semibold tabular-nums">
                  {status.data.monthSpend.toFixed(2)} $
                </span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Kufiri mujor</span>
                <span className="tabular-nums">{status.data.monthCap} $</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                {(["google", "instagram", "claude"] as const).map((k) => (
                  <span
                    key={k}
                    className={cn(
                      "rounded-full border px-2 py-0.5",
                      status.data![k]
                        ? "border-emerald-600/30 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300"
                        : "text-muted-foreground",
                    )}
                  >
                    {k === "google" ? "Google" : k === "instagram" ? "Instagram" : "Claude"}:{" "}
                    {status.data![k] ? "gati" : "mungon çelësi"}
                  </span>
                ))}
              </div>
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}

/** "Analizo të gjitha": unscored open leads, one by one, stopping at the cost cap. */
function BatchAnalyze({ status }: { status?: IntelStatus }) {
  const qc = useQueryClient();
  const [cap, setCap] = useState("5");
  const [running, setRunning] = useState(false);
  const [log, setLog] = useState<{ name: string; text: string }[]>([]);
  const [spent, setSpent] = useState(0);
  const stopRef = useRef(false);

  const leads = useQuery({
    queryKey: ["leads", "unscored"],
    queryFn: async () => {
      const { data } = await db
        .from("leads")
        .select(
          "id,name,phone,website,industry,address,google_place_id,instagram_handle,meta_ads,stage,lead_score",
        )
        .is("lead_score", null)
        .not("stage", "in", "(won,lost)");
      return (data ?? []) as (LeadLite & { stage: string })[];
    },
  });

  async function run() {
    const capUsd = Number(cap.replace(",", ".")) || 0;
    stopRef.current = false;
    setRunning(true);
    setLog([]);
    let total = 0;
    for (const lead of leads.data ?? []) {
      if (stopRef.current) break;
      if (total + COST_PER_LEAD_BATCH > capUsd) {
        setLog((l) => [...l, { name: "—", text: `U ndal: arriti kufirin ${capUsd} $` }]);
        break;
      }
      try {
        const out = await runAnalysis(
          { lead, lang: defaultLang(lead), withPitch: false, interactive: false },
          { onSteps: () => {}, onFacts: () => {} },
        );
        total += out.cost;
        setSpent(total);
        const a = out.analysis;
        setLog((l) => [
          ...l,
          {
            name: lead.name,
            text: out.needsGooglePick
              ? "duhet zgjedhur biznesi në Google (hapeni lead-in)"
              : a?.score != null
                ? `${a.score} ${a.tier}`
                : "pa të dhëna të mjaftueshme",
          },
        ]);
      } catch (e) {
        setLog((l) => [...l, { name: lead.name, text: `gabim: ${(e as Error).message}` }]);
        if (/kufiri/i.test((e as Error).message)) break;
      }
    }
    setRunning(false);
    qc.invalidateQueries({ queryKey: ["leads"] });
  }

  const n = leads.data?.length ?? 0;
  return (
    <Panel title="Analizo të gjitha" bodyClassName="space-y-3 p-4 text-sm">
      <p className="text-muted-foreground">
        {n} lead-e të hapura pa pikë. Kontrollon Google, website-in dhe Instagram-in (kur dihet) dhe
        llogarit pikët. Pitch-i shkruhet kur e hapni lead-in. Rreth {COST_PER_LEAD_BATCH.toFixed(2)}{" "}
        $ për lead.
      </p>
      <label className="flex items-center justify-between gap-3">
        <span>Kufiri i kostos për këtë herë ($)</span>
        <Input
          value={cap}
          onChange={(e) => setCap(e.target.value)}
          inputMode="decimal"
          className="h-8 w-20 text-right"
        />
      </label>
      {status && status.monthSpend >= status.monthCap && (
        <p className="text-destructive">Kufiri mujor ({status.monthCap} $) është arritur.</p>
      )}
      {running ? (
        <Button variant="outline" className="w-full" onClick={() => (stopRef.current = true)}>
          <Square /> Ndal ({spent.toFixed(2)} $)
        </Button>
      ) : (
        <Button className="w-full" onClick={run} disabled={!n}>
          <Play /> Analizo {n} lead-e
        </Button>
      )}
      {!!log.length && (
        <ul className="max-h-60 space-y-1 overflow-y-auto rounded-lg border p-2 text-xs">
          {log.map((l, i) => (
            <li key={i} className="flex justify-between gap-2">
              <span className="truncate">{l.name}</span>
              <span className="shrink-0 text-muted-foreground">{l.text}</span>
            </li>
          ))}
        </ul>
      )}
      {!running && !!log.length && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Sparkles className="h-3.5 w-3.5" /> Kosto gjithsej: {spent.toFixed(3)} $
        </p>
      )}
    </Panel>
  );
}
