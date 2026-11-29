import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { toast } from "sonner";
import { ArrowLeft, Check, Download, FileSignature, Link2, Pencil, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { BrandDocument } from "@/components/brand-document";
import { CmimorjaPreview } from "@/components/cmimorja-preview";
import { ListSkeleton } from "@/components/page";
import { shareUrl, type DocData } from "@/lib/documents";
import { itemsToOffer, type ProposalRow } from "@/lib/offer-store";
import { priceOffer } from "@/lib/offer";
import { fmtDate, fmtMoney } from "@/lib/format";
import { logActivity } from "@/lib/crm";
import { cn } from "@/lib/utils";
import { DeleteButton } from "@/components/delete-button";
import { deleteDocument } from "@/lib/doc-delete";
import { CONTRACT_TERMS_DEFAULT } from "@/lib/catalog";

type ProposalStatus = "draft" | "sent" | "viewed" | "accepted" | "rejected";

export const Route = createFileRoute("/_authenticated/proposals/$id")({
  head: () => ({ meta: [{ title: "Propozimi · EB Staff Hub" }] }),
  component: ProposalDetailPage,
});

const STEPS: { id: ProposalStatus; label: string }[] = [
  { id: "draft", label: "Draft" },
  { id: "sent", label: "Dërguar" },
  { id: "viewed", label: "Shikuar" },
];

function ProposalDetailPage() {
  const { id } = Route.useParams();
  const { t } = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ["proposal", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proposals")
        .select("*, proposal_items(*), leads(id,name,phone,email,address,contact_person)")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const offer = data ? itemsToOffer(data as unknown as ProposalRow) : null;

  // Printing on this page outputs only the A4 sheets.
  useEffect(() => {
    if (!offer) return;
    document.body.classList.add("cm-mode");
    return () => document.body.classList.remove("cm-mode");
  }, [offer]);

  const updStatus = useMutation({
    mutationFn: async (status: ProposalStatus) => {
      const { error } = await supabase.from("proposals").update({ status }).eq("id", id);
      if (error) throw error;
      await logActivity({
        leadId: data?.lead_id ?? null,
        kind: "proposal",
        action: "status_change",
        description: `Propozimi për ${data?.client ?? ""}: ${t(`pstatus.${status}`)}`,
        entityType: "proposal",
        entityId: id,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["proposal", id] });
      qc.invalidateQueries({ queryKey: ["proposals"] });
      toast.success("Statusi u ndryshua.");
    },
    onError: () => toast.error(t("toast.error")),
  });

  const createContract = useMutation({
    mutationFn: async () => {
      const { data: user } = await supabase.auth.getUser();
      const lead =
        (data as unknown as { leads?: Record<string, string | null> | null }).leads ?? null;
      const { data: contract, error } = await supabase
        .from("contracts")
        .insert({
          client: data!.client,
          title: `Kontratë shërbimi · ${data!.client}`,
          intro: `Kjo kontratë lidhet ndërmjet EB Services (Ofruesi i shërbimit) dhe ${data!.client} (Klienti).`,
          terms: CONTRACT_TERMS_DEFAULT,
          status: "draft",
          lead_id: data!.lead_id,
          contact_person: lead?.contact_person ?? null,
          client_phone: lead?.phone ?? null,
          client_email: lead?.email ?? null,
          client_address: lead?.address ?? null,
          vat_enabled: false,
          vat_rate: Number(data!.vat_rate),
          billing_cycle: "monthly",
          start_date: new Date().toISOString().slice(0, 10),
          created_by: user.user?.id,
        })
        .select()
        .single();
      if (error || !contract) throw error;

      const items = (data!.proposal_items ?? []).map((item) => ({
        contract_id: contract.id,
        group_label: item.group_label,
        plan_label: item.plan_label,
        description: item.description,
        includes: item.includes,
        period: item.period,
        quantity: Number(item.quantity),
        unit_price: Number(item.unit_price),
        position: item.position,
      }));
      if (items.length) {
        const { error: itemsError } = await supabase.from("contract_items").insert(items);
        if (itemsError) throw itemsError;
      }
      return contract.id;
    },
    onSuccess: (contractId) => {
      toast.success(t("contract.created_from_proposal"));
      navigate({ to: "/contracts/$id/edit", params: { id: contractId } });
    },
    onError: () => toast.error(t("toast.error")),
  });

  const remove = useMutation({
    mutationFn: () =>
      deleteDocument({ kind: "proposal", id, client: data!.client, leadId: data!.lead_id }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["proposals"] });
      toast.success("Propozimi u fshi.");
      navigate({ to: "/proposals" });
    },
    onError: () => toast.error("Propozimi nuk u fshi. Provoni përsëri."),
  });

  if (isLoading || !data)
    return (
      <div className="mx-auto max-w-5xl rounded-xl border bg-card">
        <ListSkeleton rows={4} />
      </div>
    );

  async function copyLink() {
    const url = shareUrl("proposal", data!.public_token);
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("share.copied"));
    } catch {
      window.prompt(t("share.link"), url);
    }
  }

  function downloadPdf() {
    const previous = document.title;
    document.title = `Cmimorja - ${data!.client}`;
    setTimeout(() => {
      window.print();
      document.title = previous;
    }, 100);
  }

  const status = data.status as ProposalStatus;
  const totals = offer ? priceOffer(offer) : null;
  const stepIndex =
    status === "accepted" || status === "rejected" ? 3 : STEPS.findIndex((s) => s.id === status);

  return (
    <div className="mx-auto max-w-[1100px] space-y-5">
      <div className="cm-noprint space-y-5 print:hidden">
        <Link
          to="/proposals"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> {t("prop.back")}
        </Link>

        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="kicker mb-1">Propozim · {fmtDate(data.created_at)}</p>
            <h1 className="text-2xl font-bold sm:text-3xl">{data.client}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {totals
                ? `${fmtMoney(totals.oneTimeTotal)} një herë · ${fmtMoney(totals.monthlyTotal)}/muaj`
                : data.title}
              {data.valid_until ? ` · Vlen deri më ${fmtDate(data.valid_until)}` : ""}
              {data.lead_id && (
                <>
                  {" · "}
                  <Link
                    to="/leads/$id"
                    params={{ id: data.lead_id }}
                    className="text-primary hover:underline"
                  >
                    Hap lead-in
                  </Link>
                </>
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {offer && (
              <Button variant="outline" asChild>
                <Link to="/cmimore" search={{ proposal: id } as never}>
                  <Pencil /> Ndrysho
                </Link>
              </Button>
            )}
            <Button variant="outline" onClick={copyLink}>
              <Link2 /> {t("share.copy")}
            </Button>
            <Button
              variant="outline"
              disabled={createContract.isPending}
              onClick={() => createContract.mutate()}
            >
              <FileSignature /> {t("contract.create_from_proposal")}
            </Button>
            <Button onClick={offer ? downloadPdf : () => window.print()}>
              <Download /> Shkarko PDF
            </Button>
            <DeleteButton
              title="Ta fshij këtë propozim?"
              description={`Propozimi për ${data.client} fshihet përgjithmonë, bashkë me lidhjen publike. Lead-i dhe kontratat e krijuara nga ky propozim nuk preken.`}
              pending={remove.isPending}
              onConfirm={() => remove.mutate()}
            />
          </div>
        </div>

        {/* Status timeline: Draft → Dërguar → Shikuar → Pranuar / Refuzuar */}
        <div className="rounded-xl border bg-card p-4 shadow-soft">
          <div className="flex flex-wrap items-center gap-2">
            {STEPS.map((s, i) => (
              <div key={s.id} className="flex items-center gap-2">
                <button
                  onClick={() => updStatus.mutate(s.id)}
                  className={cn(
                    "flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm",
                    i <= stepIndex
                      ? "border-primary/30 bg-primary/10 text-primary"
                      : "text-muted-foreground hover:text-foreground",
                    status === s.id && "font-semibold",
                  )}
                >
                  <span
                    className={cn(
                      "flex h-5 w-5 items-center justify-center rounded-full text-[11px]",
                      i <= stepIndex ? "bg-primary text-primary-foreground" : "bg-muted",
                    )}
                  >
                    {i < stepIndex ? <Check className="h-3 w-3" /> : i + 1}
                  </span>
                  {s.label}
                </button>
                <span className="hidden h-px w-6 bg-border sm:block" />
              </div>
            ))}
            <button
              onClick={() => updStatus.mutate("accepted")}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm",
                status === "accepted"
                  ? "border-emerald-600/30 bg-emerald-600/10 font-semibold text-emerald-700 dark:text-emerald-300"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Check className="h-4 w-4" /> Pranuar
            </button>
            <button
              onClick={() => updStatus.mutate("rejected")}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm",
                status === "rejected"
                  ? "border-destructive/30 bg-destructive/10 font-semibold text-destructive"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <X className="h-4 w-4" /> Refuzuar
            </button>
          </div>
        </div>
      </div>

      {offer ? (
        <CmimorjaPreview offer={offer} />
      ) : (
        <LegacyDocument data={data as unknown as Parameters<typeof toDocData>[0]} />
      )}
    </div>
  );
}

/** Proposals made before the price list existed keep the classic layout. */
function LegacyDocument({ data }: { data: Parameters<typeof toDocData>[0] }) {
  return <BrandDocument doc={toDocData(data)} />;
}

function toDocData(data: {
  id: string;
  title: string;
  client: string;
  intro: string | null;
  status: string;
  vat_rate: number | string;
  vat_enabled: boolean;
  valid_until: string | null;
  created_at: string;
  proposal_items?: {
    id: string;
    group_label: string | null;
    plan_label: string | null;
    description: string;
    includes: string | null;
    period: string | null;
    quantity: number | string;
    unit_price: number | string;
    position: number;
  }[];
}): DocData {
  return {
    kind: "proposal",
    id: data.id,
    title: data.title,
    client: data.client,
    intro: data.intro,
    status: data.status,
    vat_rate: Number(data.vat_rate),
    vat_enabled: data.vat_enabled,
    valid_until: data.valid_until,
    created_at: data.created_at,
    items: (data.proposal_items ?? []).map((i) => ({
      id: i.id,
      group_label: i.group_label,
      plan_label: i.plan_label,
      description: i.description,
      includes: i.includes,
      period: i.period,
      quantity: Number(i.quantity),
      unit_price: Number(i.unit_price),
      position: i.position,
    })),
  };
}
