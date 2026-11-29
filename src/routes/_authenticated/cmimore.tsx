import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, Eye, Pencil, RotateCcw, Save, Sparkles } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CmimorjaPreview } from "@/components/cmimorja-preview";
import { PageHeader } from "@/components/page";
import { GROUPS, PRICE_SUFFIX, SERVICES } from "@/lib/catalog";
import {
  discountLabel,
  emptyOffer,
  priceOf,
  priceOffer,
  toggleService,
  type Offer,
  type OfferDiscount,
} from "@/lib/offer";
import { fmtDate, fmtMoney } from "@/lib/format";
import { useBrand } from "@/lib/brand";
import { cn } from "@/lib/utils";
import { logActivity } from "@/lib/crm";
import {
  firstYearValue,
  itemsToOffer,
  saveOfferAsProposal,
  type ProposalRow,
} from "@/lib/offer-store";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const Route = createFileRoute("/_authenticated/cmimore")({
  head: () => ({ meta: [{ title: "Çmimorja · EB Staff Hub" }] }),
  component: CmimorePage,
});

const draftKey = (leadId: string | null) => `eb.offer.${leadId ?? "free"}`;

function loadDraft(leadId: string | null): Offer | null {
  try {
    const raw = localStorage.getItem(draftKey(leadId));
    return raw ? (JSON.parse(raw) as Offer) : null;
  } catch {
    return null;
  }
}

function CmimorePage() {
  const brand = useBrand();
  const [leadId, setLeadId] = useState<string | null>(null);
  const [offer, setOffer] = useState<Offer>(() => emptyOffer());
  const [tab, setTab] = useState<"edit" | "preview">("edit");
  const [ready, setReady] = useState(false);
  const [proposalId, setProposalId] = useState<string | null>(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [moveStage, setMoveStage] = useState(true);
  const navigate = useNavigate();
  const qc = useQueryClient();

  // ?lead=<id> preselects the client; ?proposal=<id> opens a saved proposal for editing.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pid = params.get("proposal");
    if (pid) {
      setProposalId(pid);
      supabase
        .from("proposals")
        .select("*, proposal_items(*)")
        .eq("id", pid)
        .single()
        .then(({ data }) => {
          const o = data ? itemsToOffer(data as unknown as ProposalRow) : null;
          if (o) {
            setLeadId(o.leadId);
            setOffer(o);
          } else toast.error("Ky propozim nuk u bë nga çmimorja dhe nuk mund të ndryshohet këtu.");
          setReady(true);
        });
      return;
    }
    const id = params.get("lead");
    setLeadId(id);
    let start = loadDraft(id) ?? emptyOffer("", id);
    // ?services=a,b comes from the Lead Score pitch: start with the suggested package.
    const suggested = (params.get("services") ?? "")
      .split(",")
      .map((x) => x.trim())
      .filter((x) => SERVICES.some((s) => s.id === x));
    if (suggested.length) {
      start = { ...start, lines: [] };
      for (const sid of suggested) start = toggleService(start, sid);
    }
    setOffer(start);
    setReady(true);
  }, []);

  const { data: leads = [] } = useQuery({
    queryKey: ["leads", "cmimore"],
    queryFn: async () =>
      (await supabase.from("leads").select("id,name,industry").order("name")).data ?? [],
  });

  // Fill the client name from the lead the first time.
  useEffect(() => {
    if (!leadId || offer.client) return;
    const l = leads.find((x) => x.id === leadId);
    if (l) setOffer((o) => ({ ...o, client: l.name }));
  }, [leads, leadId, offer.client]);

  // Unsaved work is kept on this device as a draft.
  useEffect(() => {
    if (!ready || proposalId) return;
    try {
      localStorage.setItem(draftKey(leadId), JSON.stringify(offer));
    } catch {
      /* ignore */
    }
  }, [offer, leadId, ready, proposalId]);

  // While on this page, printing outputs only the A4 sheets.
  useEffect(() => {
    document.body.classList.add("cm-mode");
    return () => document.body.classList.remove("cm-mode");
  }, []);

  const totals = useMemo(() => priceOffer(offer), [offer]);
  const selected = (id: string) => offer.lines.some((l) => l.serviceId === id);
  const qtyOf = (id: string) => offer.lines.find((l) => l.serviceId === id)?.qty ?? 1;
  const setQty = (id: string, qty: number) =>
    setOffer((o) => ({
      ...o,
      lines: o.lines.map((l) => (l.serviceId === id ? { ...l, qty: Math.max(1, qty || 1) } : l)),
    }));
  /** Client-specific price; typing the catalog price again removes the override. */
  const setPrice = (id: string, value: number | null) =>
    setOffer((o) => {
      const base = SERVICES.find((x) => x.id === id)?.price;
      const prices = { ...(o.prices ?? {}) };
      if (value === null || value === base || !Number.isFinite(value) || value < 0)
        delete prices[id];
      else prices[id] = value;
      return { ...o, prices };
    });
  const setDiscount = (patch: Partial<OfferDiscount> | null) =>
    setOffer((o) => ({
      ...o,
      discount:
        patch === null
          ? null
          : { kind: "percent", value: 0, appliesTo: "monthly", label: "", ...o.discount, ...patch },
    }));

  function pickLead(id: string) {
    if (id === "none") {
      setLeadId(null);
      setOffer(loadDraft(null) ?? emptyOffer());
      return;
    }
    const l = leads.find((x) => x.id === id);
    setLeadId(id);
    setOffer(loadDraft(id) ?? emptyOffer(l?.name ?? "", id));
  }

  function downloadPdf() {
    const previous = document.title;
    document.title = offer.lines.length
      ? `Cmimorja - ${offer.client || "Klienti"}`
      : `${brand.name} - Cmimorja`;
    setTab("preview");
    setTimeout(() => {
      window.print();
      document.title = previous;
    }, 150);
  }

  const save = useMutation({
    mutationFn: async () => {
      const id = await saveOfferAsProposal({ offer: { ...offer, leadId }, proposalId });
      if (leadId) {
        if (moveStage) {
          await supabase
            .from("leads")
            .update({ stage: "proposal", deal_value: firstYearValue(offer) })
            .eq("id", leadId);
        }
        await logActivity({
          leadId,
          kind: "proposal",
          action: proposalId ? "proposal_updated" : "proposal_created",
          description: `${proposalId ? "Çmimorja u përditësua" : "Çmimorja u ruajt"}: ${fmtMoney(totals.oneTimeTotal)} një herë, ${fmtMoney(totals.monthlyTotal)}/muaj`,
          entityType: "proposal",
          entityId: id,
        });
      }
      return id;
    },
    onSuccess: (id) => {
      try {
        localStorage.removeItem(draftKey(leadId));
      } catch {
        /* ignore */
      }
      qc.invalidateQueries();
      setSaveOpen(false);
      toast.success("Propozimi u ruajt.");
      navigate({ to: "/proposals/$id", params: { id } });
    },
    onError: () => toast.error("Propozimi nuk u ruajt. Provoni përsëri."),
  });

  function openSave() {
    if (!offer.lines.length) return toast.error("Zgjidhni të paktën një shërbim.");
    if (!leadId) return toast.error("Zgjidhni lead-in te 'Klienti' që propozimi të lidhet me të.");
    if (!offer.client.trim()) return toast.error("Shkruani emrin në çmimore.");
    setSaveOpen(true);
  }

  function copyWhatsApp() {
    if (!offer.lines.length) {
      toast.error("Zgjidhni të paktën një shërbim.");
      return;
    }
    const lines = totals.lines.map(
      (l) =>
        `• ${l.service.name}${l.qty > 1 ? ` × ${l.qty}` : ""}: ${l.free ? "Falas" : fmtMoney(l.total)}${l.service.billing === "monthly" ? "/muaj" : ""}`,
    );
    const parts = [
      `Përshëndetje${offer.client ? ` ${offer.client}` : ""}! Ja oferta jonë:`,
      "",
      ...lines,
      ...(offer.discount && totals.discountAmount > 0
        ? [`• ${discountLabel(offer.discount)}: −${fmtMoney(totals.discountAmount)}`]
        : []),
      "",
      totals.oneTimeTotal > 0 ? `Pagesë një herë: ${fmtMoney(totals.oneTimeTotal)}` : "",
      totals.monthlyTotal > 0 ? `Pagesë mujore: ${fmtMoney(totals.monthlyTotal)}/muaj` : "",
      `Oferta vlen deri më ${fmtDate(offer.validUntil)}.`,
      "",
      `${brand.name} · ${brand.phones[0]} · ${brand.website}`,
    ].filter((x, i, a) => x !== "" || a[i - 1] !== "");
    navigator.clipboard.writeText(parts.join("\n")).then(
      () => toast.success("Teksti u kopjua. Ngjiteni në WhatsApp."),
      () => toast.error("Nuk u kopjua. Provoni përsëri."),
    );
  }

  return (
    <div className="mx-auto max-w-[1500px]">
      <div className="cm-noprint">
        <PageHeader
          kicker="Dokumentet"
          title={proposalId ? "Ndrysho propozimin" : "Çmimorja për klient"}
          description="Zgjidhni shërbimet, dhe çmimorja krijohet vetë me çmimet tona. Pa shërbime të zgjedhura, shfaqet çmimorja e plotë."
          actions={
            <>
              <Button variant="outline" onClick={copyWhatsApp}>
                <Copy /> Kopjo për WhatsApp
              </Button>
              <Button variant="outline" onClick={downloadPdf}>
                <Download /> Shkarko PDF
              </Button>
              <Button onClick={openSave}>
                <Save /> {proposalId ? "Ruaj ndryshimet" : "Ruaj si propozim"}
              </Button>
            </>
          }
        />

        {/* Phone: switch between the form and the preview. */}
        <div className="mb-4 grid grid-cols-2 rounded-lg border bg-muted p-1 lg:hidden">
          {(["edit", "preview"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md py-2 text-sm",
                tab === k ? "bg-card font-medium shadow-sm" : "text-muted-foreground",
              )}
            >
              {k === "edit" ? <Pencil className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {k === "edit" ? "Ndrysho" : "Shiko"}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[400px_minmax(0,1fr)]">
        <aside className={cn("cm-noprint space-y-4", tab === "preview" && "hidden lg:block")}>
          <section className="space-y-3 rounded-xl border bg-card p-4 shadow-soft">
            <div className="space-y-1.5">
              <Label>Klienti</Label>
              <Select value={leadId ?? "none"} onValueChange={pickLead}>
                <SelectTrigger>
                  <SelectValue placeholder="Zgjidhni lead-in" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Pa lead (shkruaj emrin)</SelectItem>
                  {leads.map((l) => (
                    <SelectItem key={l.id} value={l.id}>
                      {l.name}
                      {l.industry ? ` · ${l.industry}` : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="client">Emri në çmimore</Label>
              <Input
                id="client"
                value={offer.client}
                onChange={(e) => setOffer((o) => ({ ...o, client: e.target.value }))}
                placeholder="p.sh. Dental Smile"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="intro">Teksti hyrës</Label>
              <Textarea
                id="intro"
                rows={3}
                value={offer.intro}
                onChange={(e) => setOffer((o) => ({ ...o, intro: e.target.value }))}
                placeholder="p.sh. Plan i shkurtër që klinika juaj të gjendet më lehtë në Google dhe të marrë më shumë termine."
              />
            </div>
          </section>

          <section className="rounded-xl border bg-card shadow-soft">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="text-sm font-semibold" style={{ fontFamily: "var(--font-sans)" }}>
                Shërbimet
              </h2>
              {offer.lines.length > 0 && (
                <button
                  onClick={() => setOffer((o) => ({ ...o, lines: [], discount: null }))}
                  className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Pastro
                </button>
              )}
            </div>
            <div className="divide-y">
              {GROUPS.map((g) => (
                <div key={g.id} className="px-4 py-3">
                  <p className="kicker mb-2">{g.title}</p>
                  <div className="space-y-1">
                    {SERVICES.filter((s) => s.group === g.id).map((s) => {
                      const on = selected(s.id);
                      return (
                        <div key={s.id} className={cn("rounded-lg px-2 py-2", on && "bg-accent")}>
                          <div className="flex items-center gap-3">
                            <label className="flex flex-1 cursor-pointer items-center gap-3">
                              <Checkbox
                                checked={on}
                                onCheckedChange={() => setOffer((o) => toggleService(o, s.id))}
                              />
                              <span className="flex-1 text-sm">
                                {s.name}
                                {s.recommended && (
                                  <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                                    Rekomandohet
                                  </span>
                                )}
                              </span>
                            </label>
                            <PriceInput
                              value={priceOf(offer, s)}
                              base={s.price}
                              suffix={PRICE_SUFFIX[s.billing]}
                              onChange={(v) => setPrice(s.id, v)}
                            />
                          </div>
                          {on && s.billing === "per_location" && (
                            <div className="ml-7 mt-2 flex items-center gap-2 text-sm">
                              <span className="text-muted-foreground">Lokacione:</span>
                              <Input
                                type="number"
                                min={1}
                                value={qtyOf(s.id)}
                                onChange={(e) => setQty(s.id, Number(e.target.value))}
                                className="h-8 w-20"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="space-y-3 rounded-xl border bg-card p-4 shadow-soft">
            <label className="flex items-center gap-3 text-sm font-medium">
              <Checkbox
                checked={!!offer.discount}
                onCheckedChange={(v) => setDiscount(v ? { value: 10 } : null)}
              />
              Zbritje
            </label>
            {offer.discount && (
              <div className="grid grid-cols-2 gap-2">
                <Input
                  type="number"
                  min={0}
                  value={offer.discount.value}
                  onChange={(e) => setDiscount({ value: Number(e.target.value) })}
                />
                <Select
                  value={offer.discount.kind}
                  onValueChange={(v) => setDiscount({ kind: v as OfferDiscount["kind"] })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="percent">%</SelectItem>
                    <SelectItem value="amount">€</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={offer.discount.appliesTo}
                  onValueChange={(v) => setDiscount({ appliesTo: v as OfferDiscount["appliesTo"] })}
                >
                  <SelectTrigger className="col-span-2">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Në pagesën mujore</SelectItem>
                    <SelectItem value="one_time">Në pagesën një herë</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  className="col-span-2"
                  placeholder="Emri i zbritjes (opsional), p.sh. Zbritje për paketë"
                  value={offer.discount.label}
                  onChange={(e) => setDiscount({ label: e.target.value })}
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="valid">Vlen deri më</Label>
              <Input
                id="valid"
                type="date"
                value={offer.validUntil}
                onChange={(e) => setOffer((o) => ({ ...o, validUntil: e.target.value }))}
              />
            </div>
          </section>

          {offer.lines.length > 0 && (
            <section className="rounded-xl border bg-card p-4 text-sm shadow-soft">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Pagesë një herë</span>
                <span className="font-semibold tabular-nums">{fmtMoney(totals.oneTimeTotal)}</span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-muted-foreground">Pagesë mujore</span>
                <span className="font-semibold tabular-nums">
                  {fmtMoney(totals.monthlyTotal)} /muaj
                </span>
              </div>
              {totals.discountAmount > 0 && (
                <div className="mt-1 flex justify-between text-primary">
                  <span>{discountLabel(offer.discount!)}</span>
                  <span className="tabular-nums">−{fmtMoney(totals.discountAmount)}</span>
                </div>
              )}
            </section>
          )}

          <section className="rounded-xl border border-dashed bg-card/60 p-4 text-sm">
            <div className="flex items-center gap-2 font-medium">
              <Sparkles className="h-4 w-4 text-primary" /> Asistenti AI
            </div>
            <p className="mt-1 text-muted-foreground">
              Së shpejti: AI lexon telefonatat dhe shënimet e lead-it, propozon shërbimet, dhe ju i
              jepni udhëzime si "hiqe chatbotin" ose "bëje 10% zbritje".
            </p>
          </section>
        </aside>

        <CmimorjaPreview offer={offer} hidden={tab === "edit"} />
      </div>
      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{proposalId ? "Ruaj ndryshimet" : "Ruaj si propozim"}</DialogTitle>
            <DialogDescription>
              Propozimi ruhet te "Propozimet", i lidhur me {offer.client || "lead-in"}. Mund ta
              hapni, ta ndryshoni dhe ta shkarkoni si PDF kurdo.
            </DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border bg-muted/40 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Pagesë një herë</span>
              <span className="font-semibold tabular-nums">{fmtMoney(totals.oneTimeTotal)}</span>
            </div>
            <div className="mt-1 flex justify-between">
              <span className="text-muted-foreground">Pagesë mujore</span>
              <span className="font-semibold tabular-nums">
                {fmtMoney(totals.monthlyTotal)} /muaj
              </span>
            </div>
          </div>
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <Checkbox
              className="mt-0.5"
              checked={moveStage}
              onCheckedChange={(v) => setMoveStage(v === true)}
            />
            <span>
              Kalo lead-in te faza <strong>Propozim</strong> dhe vendos vlerën{" "}
              <strong>{fmtMoney(firstYearValue(offer))}</strong>
              <span className="block text-xs text-muted-foreground">
                Vlera e vitit të parë: pagesa një herë + 12 × pagesa mujore.
              </span>
            </span>
          </label>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setSaveOpen(false)}>
              Anulo
            </Button>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              {save.isPending ? "Duke ruajtur…" : "Ruaj"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Editable price next to each service. Shows the base price when it was changed. */
function PriceInput({
  value,
  base,
  suffix,
  onChange,
}: {
  value: number;
  base: number;
  suffix: string;
  onChange: (v: number | null) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const custom = value !== base;
  return (
    <div className="flex shrink-0 flex-col items-end">
      <div className="flex items-center gap-1.5">
        <div
          className={cn(
            "flex h-8 items-center rounded-md border bg-background pr-2 text-sm",
            custom && "border-primary ring-1 ring-primary/30",
          )}
        >
          <input
            type="number"
            inputMode="decimal"
            min={0}
            aria-label="Çmimi"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (e.target.value !== "") onChange(Number(e.target.value));
            }}
            onBlur={() => {
              if (text === "") onChange(null);
            }}
            className="h-full w-16 bg-transparent pl-2 text-right tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          />
          <span className="pl-0.5 text-muted-foreground">€</span>
        </div>
        <span className="w-14 text-xs text-muted-foreground">{suffix}</span>
      </div>
      {custom && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="mr-14 mt-0.5 text-[11px] text-muted-foreground hover:text-foreground"
        >
          Bazë {fmtMoney(base)} · Rikthe
        </button>
      )}
    </div>
  );
}
