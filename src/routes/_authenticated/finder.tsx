import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Check,
  ExternalLink,
  Globe,
  Loader2,
  MapPin,
  Megaphone,
  Plus,
  Search,
  ScanSearch,
  Building2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ContactButtons } from "@/components/contact-buttons";
import { EmptyState, ListSkeleton, PageHeader } from "@/components/page";
import { currentUserId, logActivity } from "@/lib/crm";
import { displayPhone, normalizePhone, phoneKey } from "@/lib/phone";
import {
  ARBK_URL,
  CITIES,
  SEARCH_TIMEOUT_MS,
  NICHES,
  adLibraryLink,
  cacheKey,
  findBusinesses,
  mapsLink,
  mapsSearchLink,
  nameKey,
  type FoundBusiness,
  type Quality,
} from "@/lib/finder";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/finder")({
  head: () => ({ meta: [{ title: "Gjej biznese · EB Staff Hub" }] }),
  component: FinderPage,
});

const RADII = [3, 5, 10, 20];
const CACHE_DAYS = 7;

function readCache(key: string): FoundBusiness[] | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const { at, data } = JSON.parse(raw) as { at: number; data: FoundBusiness[] };
    return Date.now() - at < CACHE_DAYS * 864e5 ? data : null;
  } catch {
    return null;
  }
}

function FinderPage() {
  const qc = useQueryClient();
  const [nicheId, setNicheId] = useState(NICHES[0].id);
  const [cityName, setCityName] = useState(CITIES[0].name);
  const [radius, setRadius] = useState(10);
  const [results, setResults] = useState<FoundBusiness[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [onlyNoWebsite, setOnlyNoWebsite] = useState(false);
  const [onlyPhone, setOnlyPhone] = useState(false);
  const [tier, setTier] = useState<"all" | Quality>("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  // Seconds counter while a search runs.
  useEffect(() => {
    if (!loading) return;
    setElapsed(0);
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [loading]);

  const niche = NICHES.find((n) => n.id === nicheId)!;
  const city = CITIES.find((c) => c.name === cityName)!;

  const { data: leads = [] } = useQuery({
    queryKey: ["leads", "finder"],
    queryFn: async () => (await supabase.from("leads").select("id,name,phone")).data ?? [],
  });

  /** Existing lead for this business, matched by phone or name. */
  const existing = useMemo(() => {
    const byPhone = new Map<string, string>();
    const byName = new Map<string, string>();
    for (const l of leads) {
      if (l.phone) byPhone.set(phoneKey(l.phone), l.id);
      byName.set(nameKey(l.name), l.id);
    }
    return (b: FoundBusiness) =>
      (b.phone && byPhone.get(phoneKey(b.phone))) || byName.get(nameKey(b.name)) || null;
  }, [leads]);

  async function search(force = false) {
    const key = cacheKey(nicheId, cityName, radius);
    setSelected([]);
    setFailed(false);
    if (!force) {
      const cached = readCache(key);
      if (cached) {
        setResults(cached);
        toast.message(`Nga memoria: ${cached.length} biznese (pa kërkim të ri).`);
        return;
      }
    }
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    try {
      // The map servers are often slow on the first request and fast on the second,
      // so one failed attempt is retried automatically.
      let data: FoundBusiness[];
      try {
        data = await findBusinesses(niche, city, radius, controller.signal);
      } catch (e) {
        if (controller.signal.aborted) throw e;
        toast.message("Serverët e hartës janë të ngadaltë. Po provoj edhe një herë…");
        data = await findBusinesses(niche, city, radius, controller.signal);
      }
      setResults(data);
      try {
        localStorage.setItem(key, JSON.stringify({ at: Date.now(), data }));
      } catch {
        /* ignore */
      }
      if (!data.length) toast.message("Asnjë biznes nuk u gjet në hartë për këtë kërkim.");
    } catch (e) {
      setResults(null);
      if ((e as Error).message === "cancelled") {
        toast.message("Kërkimi u anulua.");
      } else {
        setFailed(true);
        toast.error(
          "Serverët e hartës nuk u përgjigjën në kohë. Provoni përsëri, ose me rreze më të vogël.",
        );
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setLoading(false);
    }
  }

  // Website/phone filters first; the quality buttons then show exact counts of what remains.
  const base = (results ?? []).filter(
    (b) => (!onlyNoWebsite || !b.website) && (!onlyPhone || !!b.phone),
  );
  const tierCount = (q: "all" | Quality) =>
    q === "all" ? base.length : base.filter((b) => b.quality === q).length;
  const visible = tier === "all" ? base : base.filter((b) => b.quality === tier);
  const resetFilters = () => {
    setOnlyNoWebsite(false);
    setOnlyPhone(false);
    setTier("all");
  };

  const addLeads = useMutation({
    mutationFn: async (items: FoundBusiness[]) => {
      const uid = await currentUserId();
      const fresh = items.filter((b) => !existing(b));
      if (!fresh.length) return 0;
      const rows = fresh.map((b) => ({
        name: b.name,
        phone: normalizePhone(b.phone) ?? b.phone,
        website: b.website,
        email: b.email,
        address: b.address,
        industry: niche.industry,
        stage: "new_lead" as const,
        status: "new" as const,
        source: "other" as const,
        tags: ["gjej-biznese"],
        notes: [
          "Gjetur me 'Gjej biznese' (OpenStreetMap).",
          b.facebook ? `Facebook: ${b.facebook}` : "",
          b.instagram ? `Instagram: ${b.instagram}` : "",
          b.hours ? `Orari: ${b.hours}` : "",
          b.description ?? `Ideja: ${b.pitch}`,
        ]
          .filter(Boolean)
          .join("\n"),
        created_by: uid,
        assigned_to: uid,
      }));
      const { data, error } = await supabase.from("leads").insert(rows).select("id,name");
      if (error) throw error;
      for (const l of data ?? []) {
        await logActivity({
          leadId: l.id,
          kind: "note",
          action: "created",
          description: "Lead i shtuar nga 'Gjej biznese'",
        });
      }
      return data?.length ?? 0;
    },
    onSuccess: (n) => {
      qc.invalidateQueries({ queryKey: ["leads"] });
      setSelected([]);
      toast.success(
        n ? `${n} ${n === 1 ? "lead u shtua" : "lead-e u shtuan"}.` : "Këto janë tashmë lead-e.",
      );
    },
    onError: () => toast.error("Lead-et nuk u shtuan. Provoni përsëri."),
  });

  const selectable = visible.filter((b) => !existing(b));
  const allChecked = selectable.length > 0 && selectable.every((b) => selected.includes(b.key));

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        kicker="Shitja"
        title="Gjej biznese"
        description="Zgjidhni fushën dhe qytetin. Gjejmë bizneset në hartë, i renditim sipas mundësisë, dhe i shtoni si lead me një klik."
      />

      <section className="mb-5 rounded-xl border bg-card p-4 shadow-soft">
        <div className="grid gap-3 sm:grid-cols-[1.4fr_1fr_0.7fr_auto]">
          <Select value={nicheId} onValueChange={setNicheId}>
            <SelectTrigger aria-label="Fusha">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {NICHES.map((n) => (
                <SelectItem key={n.id} value={n.id}>
                  {n.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={cityName} onValueChange={setCityName}>
            <SelectTrigger aria-label="Qyteti">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CITIES.map((c) => (
                <SelectItem key={c.name} value={c.name}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={String(radius)} onValueChange={(v) => setRadius(Number(v))}>
            <SelectTrigger aria-label="Rrezja">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RADII.map((r) => (
                <SelectItem key={r} value={String(r)}>
                  {r} km
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button onClick={() => search()} disabled={loading} className="w-full sm:w-auto">
            {loading ? <Loader2 className="animate-spin" /> : <Search />} Kërko
          </Button>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <Checkbox
              checked={onlyNoWebsite}
              onCheckedChange={(v) => setOnlyNoWebsite(v === true)}
            />
            Vetëm pa website
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <Checkbox checked={onlyPhone} onCheckedChange={(v) => setOnlyPhone(v === true)} />
            Vetëm me telefon
          </label>
          <a
            href={mapsSearchLink(niche, city)}
            target="_blank"
            rel="noreferrer"
            className="ml-auto inline-flex items-center gap-1.5 text-primary hover:underline"
          >
            <MapPin className="h-4 w-4" /> Hape edhe në Google Maps
          </a>
        </div>
      </section>

      {loading ? (
        <div className="rounded-xl border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3 text-sm">
            <span className="flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-primary" />
              Duke kërkuar {niche.label.toLowerCase()} në {city.name}… {elapsed}s
              <span className="hidden text-muted-foreground sm:inline">
                (zakonisht 3–10 sekonda, ndalet vetë pas {Math.round(SEARCH_TIMEOUT_MS / 1000)}s)
              </span>
            </span>
            <Button size="sm" variant="outline" onClick={() => abortRef.current?.abort()}>
              Anulo
            </Button>
          </div>
          <ListSkeleton rows={6} />
        </div>
      ) : results === null ? (
        <div className="rounded-xl border bg-card shadow-soft">
          <EmptyState
            icon={failed ? ScanSearch : Building2}
            title={failed ? "Kërkimi nuk funksionoi" : "Gati për kërkim"}
            description={
              failed
                ? "Serverët e hartës ishin të ngarkuar. Provoni përsëri pas pak, zgjidhni rreze më të vogël, ose hapeni kërkimin në Google Maps."
                : "Të dhënat vijnë nga OpenStreetMap (falas dhe e lejuar). Disa biznese mund të mungojnë; për ato përdorni butonin 'Hape edhe në Google Maps' dhe shtojini me +."
            }
            action={
              <Button onClick={() => search(true)}>
                <Search /> Kërko {niche.label.toLowerCase()} në {city.name}
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <div className="mb-3 flex flex-wrap gap-2">
            {(["all", "high", "medium", "low"] as const).map((q) => (
              <button
                key={q}
                onClick={() => setTier(q)}
                className={cn(
                  "rounded-full border px-3 py-1.5 text-sm",
                  tier === q
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {q === "all"
                  ? "Të gjitha"
                  : q === "high"
                    ? "Cilësore"
                    : q === "medium"
                      ? "Mesatare"
                      : "Të dobëta"}{" "}
                <span className="tabular-nums opacity-80">{tierCount(q)}</span>
              </button>
            ))}
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm">
              <Checkbox
                checked={allChecked}
                onCheckedChange={(v) => setSelected(v ? selectable.map((b) => b.key) : [])}
              />
              {visible.length} biznese
              {results.length !== visible.length ? ` (nga ${results.length})` : ""}
            </label>
            {selected.length > 0 && (
              <Button
                size="sm"
                onClick={() => addLeads.mutate(visible.filter((b) => selected.includes(b.key)))}
                disabled={addLeads.isPending}
              >
                <Plus /> Shto të zgjedhurat ({selected.length})
              </Button>
            )}
            <button
              onClick={() => search(true)}
              className="ml-auto text-xs text-muted-foreground hover:text-foreground"
            >
              Rifresko kërkimin
            </button>
          </div>

          {visible.length === 0 ? (
            <div className="rounded-xl border bg-card shadow-soft">
              <EmptyState
                icon={ScanSearch}
                title="Asgjë me këta filtra"
                description={
                  [
                    onlyNoWebsite && "'Vetëm pa website'",
                    onlyPhone && "'Vetëm me telefon' (shumë biznese nuk e kanë telefonin në hartë)",
                    tier !== "all" && "grupi i zgjedhur i cilësisë",
                  ].filter(Boolean).length
                    ? `Rezultatet i fsheh: ${[
                        onlyNoWebsite && "'Vetëm pa website'",
                        onlyPhone &&
                          "'Vetëm me telefon' (shumë biznese nuk e kanë telefonin në hartë)",
                        tier !== "all" && "grupi i zgjedhur i cilësisë",
                      ]
                        .filter(Boolean)
                        .join(", ")}.`
                    : "Rritni rrezen ose zgjidhni qytet tjetër."
                }
                action={
                  <Button variant="outline" onClick={resetFilters}>
                    Hiq filtrat
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="space-y-2">
              {visible.map((b) => {
                const leadId = existing(b);
                return (
                  <article
                    key={b.key}
                    className={cn(
                      "rounded-xl border bg-card p-4 shadow-soft",
                      leadId && "opacity-75",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      {!leadId ? (
                        <Checkbox
                          className="mt-1"
                          checked={selected.includes(b.key)}
                          onCheckedChange={(v) =>
                            setSelected((s) => (v ? [...s, b.key] : s.filter((k) => k !== b.key)))
                          }
                        />
                      ) : (
                        <span className="mt-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white">
                          <Check className="h-3 w-3" />
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{b.name}</span>
                          <QualityBadge quality={b.quality} score={b.score} />
                          {!b.website && (
                            <span className="rounded-full bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                              Pa website
                            </span>
                          )}
                          {leadId && (
                            <Link
                              to="/leads/$id"
                              params={{ id: leadId }}
                              className="rounded-full bg-emerald-600/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-300"
                            >
                              Tashmë lead
                            </Link>
                          )}
                        </div>
                        <div className="mt-0.5 text-sm text-muted-foreground">
                          {[b.category, b.address, b.phone ? displayPhone(b.phone) : "Pa telefon"]
                            .filter(Boolean)
                            .join(" · ")}
                        </div>
                        {b.budget ? (
                          <dl className="mt-2 grid gap-1 text-sm sm:grid-cols-[auto_1fr] sm:gap-x-3">
                            <dt className="font-medium text-muted-foreground">Buxheti</dt>
                            <dd>{b.budget.length ? b.budget.join(", ") : "pa sinjale të qarta"}</dd>
                            <dt className="font-medium text-muted-foreground">Mungon</dt>
                            <dd>
                              {b.gaps.length ? b.gaps.join("; ") : "duket i rregulluar online"}
                            </dd>
                            <dt className="font-medium text-primary">Ofroji</dt>
                            <dd className="font-medium">{b.offer}</dd>
                          </dl>
                        ) : (
                          <p className="mt-1.5 text-sm">
                            <span className="font-medium text-primary">Ideja:</span> {b.pitch}
                          </p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                          {b.website && (
                            <a
                              href={
                                b.website.startsWith("http") ? b.website : `https://${b.website}`
                              }
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                            >
                              <Globe className="h-3.5 w-3.5" /> Website
                            </a>
                          )}
                          {b.facebook && (
                            <a
                              href={
                                b.facebook.startsWith("http")
                                  ? b.facebook
                                  : `https://facebook.com/${b.facebook}`
                              }
                              target="_blank"
                              rel="noreferrer"
                              className="text-muted-foreground hover:text-foreground"
                            >
                              Facebook
                            </a>
                          )}
                          {b.instagram && (
                            <a
                              href={
                                b.instagram.startsWith("http")
                                  ? b.instagram
                                  : `https://instagram.com/${b.instagram.replace(/^@/, "")}`
                              }
                              target="_blank"
                              rel="noreferrer"
                              className="text-muted-foreground hover:text-foreground"
                            >
                              Instagram
                            </a>
                          )}
                          <a
                            href={mapsLink(b)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                          >
                            <MapPin className="h-3.5 w-3.5" /> Google Maps
                          </a>
                          <a
                            href={adLibraryLink(b.name)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                          >
                            <Megaphone className="h-3.5 w-3.5" /> Reklamat në Meta
                          </a>
                          <button
                            onClick={() => {
                              navigator.clipboard.writeText(b.name).catch(() => {});
                              window.open(ARBK_URL, "_blank", "noopener");
                              toast.message("Emri u kopjua. Ngjiteni te kërkimi në ARBK.");
                            }}
                            className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> ARBK (pronari)
                          </button>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-2">
                        <ContactButtons phone={b.phone} size="sm" />
                        {!leadId && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => addLeads.mutate([b])}
                            disabled={addLeads.isPending}
                          >
                            <Plus /> <span className="hidden sm:inline">Shto te lead-et</span>
                            <span className="sm:hidden">Shto</span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
          <p className="mt-4 text-center text-xs text-muted-foreground">
            Të dhënat: © kontribuesit e OpenStreetMap. Rezultatet ruhen {CACHE_DAYS} ditë në këtë
            pajisje.
          </p>
        </>
      )}
    </div>
  );
}

const QUALITY_LABEL = {
  high: "Lead cilësor",
  medium: "Mesatar",
  low: "I dobët",
} as const;

/** Quality tier plus the 1–10 fit score. */
function QualityBadge({ quality, score }: { quality?: FoundBusiness["quality"]; score: number }) {
  const q = quality ?? (score >= 8 ? "high" : score >= 6 ? "medium" : "low");
  return (
    <span
      title="Buxheti i mundshëm × çka u mungon (1–10)"
      className={cn(
        "rounded-full px-2 py-0.5 text-[11px] font-semibold",
        q === "high"
          ? "bg-primary text-primary-foreground"
          : q === "medium"
            ? "bg-primary/10 text-primary"
            : "bg-muted text-muted-foreground",
      )}
    >
      {QUALITY_LABEL[q]} · {score}/10
    </span>
  );
}
