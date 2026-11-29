import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  CircleDashed,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Minus,
  Phone,
  Receipt,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScoreBadge } from "@/components/score-badge";
import {
  NotSetUpError,
  computeScore,
  db,
  defaultLang,
  intel,
  isFresh,
  latestAnalysis,
  loadSettings,
  runAnalysis,
  type Analysis,
  type GoogleCandidate,
  type IntelStatus,
  type LeadFacts,
  type LeadLite,
  type MetaAds,
  type PitchResult,
  type RuleResult,
  type Step,
} from "@/lib/lead-intel";
import { adLibraryLink } from "@/lib/finder";
import { whatsappHref } from "@/lib/phone";
import { fmtDateTime, fmtMoney } from "@/lib/format";
import { cn } from "@/lib/utils";

/** Lead Score panel on the lead page: "Analizo", live steps, score, pitch and facts. */
export function LeadScorePanel({ lead }: { lead: LeadLite }) {
  const qc = useQueryClient();
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [running, setRunning] = useState(false);
  const [liveFacts, setLiveFacts] = useState<LeadFacts | null>(null);
  const [lang, setLang] = useState<"sq" | "en">(defaultLang(lead));
  const [googlePick, setGooglePick] = useState<{
    candidates: GoogleCandidate[];
    query: string;
    resolve: (id: string | null) => void;
  } | null>(null);
  const [igAsk, setIgAsk] = useState<{
    suggestions: string[];
    resolve: (h: string | "none" | null) => void;
  } | null>(null);

  const latest = useQuery({
    queryKey: ["lead-analysis", lead.id],
    retry: false,
    queryFn: () => latestAnalysis(lead.id),
  });
  const settings = useQuery({
    queryKey: ["scoring-settings"],
    queryFn: loadSettings,
    staleTime: 60_000,
  });
  const status = useQuery({
    queryKey: ["intel-status"],
    retry: false,
    staleTime: 60_000,
    queryFn: () => intel<IntelStatus>("status"),
  });

  const notSetUp = latest.error instanceof NotSetUpError || status.error instanceof NotSetUpError;
  const analysis = latest.data ?? null;
  const facts = liveFacts ?? analysis?.facts ?? null;
  const result = useMemo(
    () => (facts ? computeScore(facts, settings.data) : null),
    [facts, settings.data],
  );

  async function analyze() {
    setRunning(true);
    setLiveFacts(null);
    try {
      const out = await runAnalysis(
        { lead, lang, withPitch: true, interactive: true },
        {
          onSteps: setSteps,
          onFacts: setLiveFacts,
          pickGoogle: (candidates, query) =>
            new Promise((resolve) => setGooglePick({ candidates, query, resolve })),
          confirmInstagram: (suggestions) =>
            new Promise((resolve) => setIgAsk({ suggestions, resolve })),
        },
      );
      qc.setQueryData(["lead-analysis", lead.id], out.analysis);
      qc.invalidateQueries({ queryKey: ["lead", lead.id] });
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["intel-status"] });
      toast.success(`Analiza u krye · kosto ${out.cost.toFixed(3)} $`);
    } catch (e) {
      if (e instanceof NotSetUpError) qc.setQueryData(["lead-analysis", lead.id], null);
      toast.error(
        e instanceof NotSetUpError
          ? "Lead Score nuk është aktivizuar ende."
          : `Analiza dështoi: ${(e as Error).message}`,
      );
    } finally {
      setRunning(false);
      setLiveFacts(null);
    }
  }

  /** Meta ads is manual: saving it re-scores without any paid API call. */
  async function setMetaAds(v: MetaAds) {
    const { error } = await db.from("leads").update({ meta_ads: v }).eq("id", lead.id);
    if (error) return toast.error("Nuk u ruajt.");
    qc.invalidateQueries({ queryKey: ["lead", lead.id] });
    if (analysis) {
      try {
        const saved = await intel<{ analysis: Analysis }>("save", {
          leadId: lead.id,
          facts: { ...analysis.facts, metaAds: v },
          pitch: analysis.pitch,
          lang: analysis.lang,
          costUsd: 0,
        });
        qc.setQueryData(["lead-analysis", lead.id], saved.analysis);
        qc.invalidateQueries({ queryKey: ["leads"] });
      } catch {
        /* the next analysis will pick it up */
      }
    }
    toast.success("U ruajt.");
  }

  /** For leads scored in a batch: write the pitch from the saved facts (no Google/Instagram cost). */
  async function writePitch() {
    if (!analysis) return;
    setRunning(true);
    try {
      const p = await intel<PitchResult>("pitch", { leadId: lead.id, facts: analysis.facts, lang });
      const saved = await intel<{ analysis: Analysis }>("save", {
        leadId: lead.id,
        facts: analysis.facts,
        pitch: p,
        lang,
        costUsd: Number(analysis.cost_usd) + (p.cost ?? 0),
      });
      qc.setQueryData(["lead-analysis", lead.id], saved.analysis);
      if (p.status !== "ok") toast.error("Pitch-i nuk u shkrua.");
    } catch (e) {
      toast.error(`Pitch-i nuk u shkrua: ${(e as Error).message}`);
    } finally {
      setRunning(false);
    }
  }

  if (notSetUp) return <SetupCard />;

  const fresh = isFresh(analysis);
  const pitch = !running ? (analysis?.pitch ?? null) : null;
  const missingKeys = status.data
    ? [
        !status.data.google && "Google",
        !status.data.instagram && "Instagram",
        !status.data.claude && "Claude",
      ].filter(Boolean)
    : [];

  return (
    <section className="rounded-xl border bg-card shadow-soft">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <h2 className="text-sm font-semibold" style={{ fontFamily: "var(--font-sans)" }}>
            Lead Score
          </h2>
          {result?.score != null && (
            <ScoreBadge score={result.score} tier={result.tier} size="md" />
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex h-8 rounded-lg border bg-background p-0.5 text-xs"
            title="Gjuha e pitch-it"
          >
            {(["sq", "en"] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLang(l)}
                className={cn(
                  "rounded-md px-2",
                  lang === l ? "bg-muted font-semibold" : "text-muted-foreground",
                )}
              >
                {l.toUpperCase()}
              </button>
            ))}
          </div>
          <Button size="sm" onClick={analyze} disabled={running}>
            {running ? (
              <Loader2 className="animate-spin" />
            ) : analysis ? (
              <RefreshCw />
            ) : (
              <Sparkles />
            )}
            {running ? "Duke analizuar…" : analysis ? "Ri-analizo" : "Analizo"}
          </Button>
        </div>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        {missingKeys.length > 0 && (
          <p className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Mungojnë çelësat për: {missingKeys.join(", ")}. Këto pjesë do të dalin "nuk u
            kontrollua".
          </p>
        )}

        {steps && running && <StepList steps={steps} />}

        {!analysis && !running && (
          <p className="text-sm text-muted-foreground">
            Shtypni <strong>Analizo</strong>: kontrollojmë Google, website-in dhe Instagram-in,
            llogarisim pikët dhe shkruajmë si t'i ndihmojmë. Rreth 20 sekonda.
          </p>
        )}

        {result && facts && (
          <>
            <ScoreSummary result={result} />
            <Holding rules={result.rules} />
            {pitch && pitch.status === "ok" && <Pitch pitch={pitch} lead={lead} />}
            {!pitch && analysis && !running && (
              <Button variant="outline" size="sm" onClick={writePitch}>
                <Sparkles /> Shkruaj pitch-in (rreth 0,02 $)
              </Button>
            )}
            {pitch && pitch.status !== "ok" && !running && (
              <p className="text-sm text-muted-foreground">
                Pitch-i nuk u shkrua ({pitch.reason ?? "nuk u kontrollua"}).
              </p>
            )}
            <FactsGrid facts={facts} lead={lead} onMetaAds={setMetaAds} />
            <WhyScore rules={result.rules} />
            {analysis && !running && (
              <p className="text-xs text-muted-foreground">
                Analizuar më {fmtDateTime(analysis.created_at)} · kosto{" "}
                {Number(analysis.cost_usd).toFixed(3)} $ ·{" "}
                {fresh ? "e vlefshme 7 ditë" : "më e vjetër se 7 ditë: ri-analizojeni"}
              </p>
            )}
          </>
        )}
      </div>

      <GooglePicker
        state={googlePick}
        onDone={(id) => {
          googlePick?.resolve(id);
          setGooglePick(null);
        }}
      />
      <InstagramConfirm
        state={igAsk}
        onDone={(h) => {
          igAsk?.resolve(h);
          setIgAsk(null);
        }}
      />
    </section>
  );
}

function SetupCard() {
  return (
    <section className="rounded-xl border border-dashed bg-card/60 p-4 text-sm sm:p-5">
      <div className="flex items-center gap-2 font-medium">
        <Sparkles className="h-4 w-4 text-primary" /> Lead Score
      </div>
      <p className="mt-1 text-muted-foreground">
        Nuk është aktivizuar ende. Duhen tabelat e reja në databazë, funksioni në Supabase dhe
        çelësat (Google, Instagram, Claude). Sapo të jenë gati, këtu shfaqet butoni "Analizo".
      </p>
    </section>
  );
}

function StepList({ steps }: { steps: Step[] }) {
  return (
    <ol className="grid gap-2 sm:grid-cols-5">
      {steps.map((s) => (
        <li
          key={s.id}
          className={cn(
            "flex items-start gap-2 rounded-lg border p-2.5 text-sm",
            s.state === "running" && "border-primary/40 bg-primary/5",
            s.state === "waiting" && "border-amber-500/40 bg-amber-500/5",
          )}
        >
          <span className="mt-0.5">
            {s.state === "done" ? (
              <Check className="h-4 w-4 text-emerald-600" />
            ) : s.state === "running" ? (
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
            ) : s.state === "failed" ? (
              <X className="h-4 w-4 text-destructive" />
            ) : s.state === "skipped" ? (
              <Minus className="h-4 w-4 text-muted-foreground" />
            ) : s.state === "waiting" ? (
              <AlertTriangle className="h-4 w-4 text-amber-600" />
            ) : (
              <CircleDashed className="h-4 w-4 text-muted-foreground" />
            )}
          </span>
          <span className="min-w-0">
            <span className="font-medium">{s.label}</span>
            {s.note && (
              <span className="block truncate text-xs text-muted-foreground">{s.note}</span>
            )}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Bar({ label, value, hint }: { label: string; value: number | null; hint: string }) {
  return (
    <div>
      <div className="flex justify-between text-xs">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {value == null ? "–" : `${value}/100`}
        </span>
      </div>
      <div className="mt-1 h-2 rounded-full bg-muted">
        <div className="h-2 rounded-full bg-primary" style={{ width: `${value ?? 0}%` }} />
      </div>
      <p className="mt-1 text-[11px] text-muted-foreground">{hint}</p>
    </div>
  );
}

function ScoreSummary({ result }: { result: ReturnType<typeof computeScore> }) {
  return (
    <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
      <div className="flex items-center gap-4">
        <div
          className={cn(
            "flex h-20 w-20 flex-col items-center justify-center rounded-2xl text-white",
            result.tier === "hot"
              ? "bg-red-600"
              : result.tier === "warm"
                ? "bg-amber-500"
                : result.tier === "cold"
                  ? "bg-sky-600"
                  : "bg-muted-foreground",
          )}
        >
          <span
            className="text-3xl font-extrabold tabular-nums leading-none"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {result.score ?? "–"}
          </span>
          <span className="mt-1 text-[11px] font-semibold uppercase tracking-wider">
            {result.tier ? { hot: "Hot", warm: "Warm", cold: "Cold" }[result.tier] : "Pa pikë"}
          </span>
        </div>
        <div className="text-xs text-muted-foreground sm:hidden">
          {result.coverage.checked} nga {result.coverage.total} burime
        </div>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Bar label="NEED" value={result.need} hint="Sa mund t'i ndihmojmë të rriten" />
        <Bar label="FIT" value={result.fit} hint="Sa i përshtatshëm është për ne" />
        <p className="text-xs text-muted-foreground sm:col-span-2">
          {result.coverage.checked} nga {result.coverage.total} burime u kontrolluan
          {result.lowConfidence && " · pak të dhëna: nuk mund të jetë Hot"}
          {result.closed && " · biznesi është i mbyllur në Google"}
          {result.score == null && " · duhen më shumë të dhëna për pikët"}
        </p>
      </div>
    </div>
  );
}

function Holding({ rules }: { rules: RuleResult[] }) {
  const fired = rules
    .filter((r) => r.side === "need" && r.state === "fired")
    .sort((a, b) => b.points - a.points);
  return (
    <div>
      <h3 className="kicker mb-2">Çka po e mban prapa</h3>
      {fired.length === 0 ? (
        <p className="text-sm text-muted-foreground">Asgjë e qartë nga të dhënat e kontrolluara.</p>
      ) : (
        <ul className="space-y-1.5">
          {fired.map((r) => (
            <li key={r.id} className="flex items-start justify-between gap-3 text-sm">
              <span>
                <span className="font-medium">{r.label}</span>
                {r.detail && <span className="text-muted-foreground"> · {r.detail}</span>}
              </span>
              <span className="shrink-0 text-xs font-semibold tabular-nums text-primary">
                +{r.points}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Pitch({ pitch, lead }: { pitch: PitchResult; lead: LeadLite }) {
  const wa = pitch.whatsapp ? whatsappHref(lead.phone, pitch.whatsapp) : undefined;
  const ids = pitch.package?.items.map((i) => i.service_id).join(",") ?? "";
  const copy = (t: string) =>
    navigator.clipboard.writeText(t).then(
      () => toast.success("U kopjua."),
      () => toast.error("Nuk u kopjua."),
    );
  return (
    <div className="space-y-4">
      <div>
        <h3 className="kicker mb-2">Si i ndihmojmë të marrin më shumë klientë</h3>
        <ol className="space-y-2">
          {pitch.services?.map((s, i) => (
            <li key={s.service_id} className="rounded-lg border bg-background p-3 text-sm">
              <div className="font-semibold">
                {i + 1}. {s.name}
              </div>
              <p className="mt-0.5">{s.reason}</p>
            </li>
          ))}
        </ol>
        {pitch.package && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-[#0d0d1c] p-3 text-sm text-white">
            <div>
              <div className="text-xs text-white/70">Paketa e sugjeruar</div>
              <div className="font-medium">
                {pitch.package.items
                  .map((i) => (i.free ? `${i.name} (falas)` : i.name))
                  .join(" + ")}
              </div>
              <div className="mt-0.5 tabular-nums">
                {pitch.package.oneTime > 0 && `${fmtMoney(pitch.package.oneTime)} një herë`}
                {pitch.package.oneTime > 0 && pitch.package.monthly > 0 && " + "}
                {pitch.package.monthly > 0 && `${fmtMoney(pitch.package.monthly)}/muaj`}
              </div>
            </div>
            <Button size="sm" variant="secondary" asChild>
              <Link to="/cmimore" search={{ lead: lead.id, services: ids } as never}>
                <Receipt /> Hap në Çmimore
              </Link>
            </Button>
          </div>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        {pitch.whatsapp && (
          <div className="rounded-lg border bg-background p-3 text-sm">
            <div className="kicker mb-1.5">Mesazhi i parë në WhatsApp</div>
            <p className="whitespace-pre-wrap">{pitch.whatsapp}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {wa && (
                <Button size="sm" asChild className="bg-emerald-600 hover:bg-emerald-600/90">
                  <a href={wa} target="_blank" rel="noreferrer">
                    <MessageCircle /> Hap në WhatsApp
                  </a>
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => copy(pitch.whatsapp!)}>
                <Copy /> Kopjo
              </Button>
            </div>
          </div>
        )}
        {pitch.call_opener && (
          <div className="rounded-lg border bg-background p-3 text-sm">
            <div className="kicker mb-1.5 flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5" /> 30 sekondat e para në telefon
            </div>
            <p className="whitespace-pre-wrap">{pitch.call_opener}</p>
          </div>
        )}
      </div>

      {!!pitch.objections?.length && (
        <div>
          <h3 className="kicker mb-2">Kundërshtimet më të mundshme</h3>
          <div className="grid gap-2 lg:grid-cols-2">
            {pitch.objections.map((o) => (
              <div key={o.objection} className="rounded-lg border bg-background p-3 text-sm">
                <div className="font-medium">"{o.objection}"</div>
                <p className="mt-1 text-muted-foreground">{o.answer}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3 border-b py-1.5 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );
}
const NC = <span className="font-normal text-muted-foreground">nuk u kontrollua</span>;
const yesNo = (v: boolean | null | undefined) => (v == null ? NC : v ? "Po" : "Jo");

function FactsGrid({
  facts,
  lead,
  onMetaAds,
}: {
  facts: LeadFacts;
  lead: LeadLite;
  onMetaAds: (v: MetaAds) => void;
}) {
  const g = facts.google;
  const w = facts.website;
  const ig = facts.instagram;
  return (
    <div>
      <h3 className="kicker mb-2">Faktet</h3>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="rounded-lg border bg-background p-3">
          <div className="mb-1 flex items-center justify-between text-sm font-semibold">
            Google Business
            {g.status === "ok" && g.mapsUrl && (
              <a
                href={g.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-normal text-primary hover:underline"
              >
                Hap në Maps
              </a>
            )}
          </div>
          {g.status === "ok" ? (
            <>
              <Fact label="Vlerësimi" value={g.rating ?? "–"} />
              <Fact label="Recensione" value={g.reviews ?? 0} />
              <Fact label="Foto" value={g.photos === 10 ? "10+" : g.photos} />
              <Fact label="Oraret" value={yesNo(g.hasHours)} />
              <Fact label="Website në profil" value={g.websiteUri ? "Po" : "Jo"} />
              <Fact label="Profil i plotë" value={yesNo(g.complete)} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {g.status === "not_found" ? "Nuk u gjet në Google Maps." : "Nuk u kontrollua."}
            </p>
          )}
        </div>

        <div className="rounded-lg border bg-background p-3">
          <div className="mb-1 text-sm font-semibold">Website</div>
          {w.kind === "own" ? (
            <>
              <Fact
                label="Adresa"
                value={
                  <a
                    href={w.url ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary hover:underline"
                  >
                    {(w.url ?? "").replace(/^https?:\/\//, "").slice(0, 32)}
                  </a>
                }
              />
              <Fact label="Shpejtësia në mobil" value={w.speed != null ? `${w.speed}/100` : NC} />
              <Fact label="I përshtatur për telefon" value={yesNo(w.mobileFriendly)} />
              <Fact label="Meta Pixel" value={yesNo(w.pixel)} />
              <Fact
                label="Kontakt / rezervim"
                value={
                  w.contact
                    ? [
                        w.contact.call && "Thirrje",
                        w.contact.whatsapp && "WhatsApp",
                        w.contact.booking && "Rezervim",
                        w.contact.form && "Formular",
                      ]
                        .filter(Boolean)
                        .join(", ") || "Asnjë"
                    : NC
                }
              />
            </>
          ) : w.kind === "social" ? (
            <p className="text-sm">
              Vetëm lidhje në <strong>{w.socialHost}</strong>, jo website i vërtetë.
            </p>
          ) : w.kind === "none" ? (
            <p className="text-sm">Nuk ka website.</p>
          ) : (
            <p className="text-sm text-muted-foreground">Nuk u kontrollua.</p>
          )}
        </div>

        <div className="rounded-lg border bg-background p-3">
          <div className="mb-1 flex items-center justify-between text-sm font-semibold">
            Instagram
            {ig.handle && (
              <a
                href={`https://instagram.com/${ig.handle}`}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-normal text-primary hover:underline"
              >
                @{ig.handle}
              </a>
            )}
          </div>
          {ig.status === "ok" ? (
            <>
              <Fact label="Ndjekës" value={ig.followers ?? "–"} />
              <Fact label="Postime në 30 ditë" value={ig.postsLast30 ?? "–"} />
              <Fact
                label="Postimi i fundit"
                value={
                  ig.lastPostAt
                    ? ig.lastPostAt.slice(0, 10).split("-").reverse().join(".")
                    : "Asnjë"
                }
              />
              <Fact label="Engagement" value={ig.engagement != null ? `${ig.engagement}%` : "–"} />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {ig.status === "not_business"
                ? "Llogari personale ose private: nuk u kontrollua."
                : ig.status === "no_account"
                  ? "Nuk ka Instagram."
                  : "Nuk u kontrollua."}
            </p>
          )}
        </div>

        <div className="rounded-lg border bg-background p-3">
          <div className="mb-2 text-sm font-semibold">Reklama në Meta</div>
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ["po", "Po"],
                ["jo", "Jo"],
                ["nuk_dihet", "Nuk dihet"],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                onClick={() => onMetaAds(v)}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm",
                  facts.metaAds === v
                    ? "border-primary bg-primary text-primary-foreground"
                    : "hover:bg-muted",
                )}
              >
                {label}
              </button>
            ))}
            <a
              href={adLibraryLink(lead.name)}
              target="_blank"
              rel="noreferrer"
              className="ml-auto inline-flex items-center gap-1 text-sm text-primary hover:underline"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Kontrollo te Ad Library
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}

function WhyScore({ rules }: { rules: RuleResult[] }) {
  const [open, setOpen] = useState(false);
  const row = (r: RuleResult) => (
    <tr key={r.id} className="border-b last:border-0">
      <td className="py-1.5 pr-2">
        {r.label}
        {r.detail && <span className="text-muted-foreground"> · {r.detail}</span>}
      </td>
      <td className="whitespace-nowrap py-1.5 text-right tabular-nums">
        {r.state === "not_checked" ? (
          <span className="text-muted-foreground">nuk u kontrollua · 0</span>
        ) : r.state === "not_applicable" ? (
          <span className="text-muted-foreground">s'aplikohet</span>
        ) : (
          <span className={r.points > 0 ? "font-semibold text-primary" : "text-muted-foreground"}>
            {r.points} / {r.max}
          </span>
        )}
      </td>
    </tr>
  );
  return (
    <div className="rounded-lg border">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between px-3 py-2.5 text-sm font-medium"
      >
        Pse ky score? (çdo rregull me pikët)
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="grid gap-4 border-t p-3 lg:grid-cols-2">
          {(["need", "fit"] as const).map((side) => (
            <div key={side}>
              <div className="kicker mb-1">
                {side === "need" ? "NEED · sa mund t'i ndihmojmë" : "FIT · sa i përshtatshëm"}
              </div>
              <table className="w-full text-sm">
                <tbody>{rules.filter((r) => r.side === side).map(row)}</tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GooglePicker({
  state,
  onDone,
}: {
  state: { candidates: GoogleCandidate[]; query: string } | null;
  onDone: (placeId: string | null) => void;
}) {
  return (
    <Dialog open={!!state} onOpenChange={(v) => !v && onDone(null)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Cili është biznesi i saktë?</DialogTitle>
          <DialogDescription>
            Google gjeti disa rezultate për "{state?.query}". Zgjedhja ruhet te lead-i dhe nuk ju
            pyesim më.
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[50vh] space-y-2 overflow-y-auto">
          {state?.candidates.map((c) => (
            <button
              key={c.placeId}
              onClick={() => onDone(c.placeId)}
              className="block w-full rounded-lg border p-3 text-left text-sm hover:border-primary/50 hover:bg-accent"
            >
              <div className="font-medium">{c.name}</div>
              <div className="text-xs text-muted-foreground">
                {[
                  c.address,
                  c.phone,
                  c.rating != null && `${c.rating}★ · ${c.reviews ?? 0} recensione`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
            </button>
          ))}
        </div>
        <Button variant="outline" onClick={() => onDone(null)}>
          Asnjë nga këto
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function InstagramConfirm({
  state,
  onDone,
}: {
  state: { suggestions: string[] } | null;
  onDone: (handle: string | "none" | null) => void;
}) {
  const [text, setText] = useState("");
  useEffect(() => setText(state?.suggestions[0] ?? ""), [state]);
  return (
    <Dialog open={!!state} onOpenChange={(v) => !v && onDone(null)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Instagram-i i biznesit</DialogTitle>
          <DialogDescription>
            {state?.suggestions.length
              ? "E gjetëm në website-in e tyre. Konfirmojeni ose shkruani tjetrin."
              : "Nuk e gjetëm vetë. Shkruajeni nëse e dini, ose kalojeni."}
          </DialogDescription>
        </DialogHeader>
        {!!state?.suggestions.length && (
          <div className="flex flex-wrap gap-2">
            {state.suggestions.map((s) => (
              <button
                key={s}
                onClick={() => setText(s)}
                className={cn(
                  "rounded-full border px-3 py-1 text-sm",
                  text === s && "border-primary bg-accent",
                )}
              >
                @{s}
              </button>
            ))}
          </div>
        )}
        <Input
          value={text}
          onChange={(e) => setText(e.target.value.replace(/^@/, ""))}
          placeholder="emri_ne_instagram"
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" onClick={() => onDone(null)}>
            Kalo
          </Button>
          <Button variant="outline" onClick={() => onDone("none")}>
            Nuk ka Instagram
          </Button>
          <Button disabled={!text.trim()} onClick={() => onDone(text.trim().toLowerCase())}>
            Konfirmo
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
