import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { DeleteButton } from "@/components/delete-button";
import { deleteDocument } from "@/lib/doc-delete";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ArrowLeft, Printer, Link2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BrandDocument } from "@/components/brand-document";
import { CONTRACT_STATUSES, shareUrl, type ContractStatus, type DocData } from "@/lib/documents";
import { logActivity } from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/contracts/$id")({
  head: () => ({
    meta: [
      { title: "Contract — EB Services CRM" },
      {
        name: "description",
        content: "View, share and print a branded EB Services client contract.",
      },
      { property: "og:title", content: "Contract — EB Services CRM" },
      {
        property: "og:description",
        content: "View, share and print a branded EB Services client contract.",
      },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ContractDetailPage,
});

function ContractDetailPage() {
  const { id } = Route.useParams();
  const { t } = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data } = useQuery({
    queryKey: ["contract", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contracts")
        .select("*, contract_items(*)")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const updStatus = useMutation({
    mutationFn: async (status: ContractStatus) => {
      const { error } = await supabase
        .from("contracts")
        .update({ status, signed_at: status === "signed" ? new Date().toISOString() : null })
        .eq("id", id);
      if (error) throw error;
      await logActivity({
        leadId: data?.lead_id ?? null,
        kind: "note",
        action: "contract_status",
        description: `Contract "${data?.title ?? ""}" → ${status}`,
        entityType: "contract",
        entityId: id,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contract", id] });
      qc.invalidateQueries({ queryKey: ["contracts"] });
      qc.invalidateQueries({ queryKey: ["recent-activity"] });
      toast.success(t("toast.saved"));
    },
    onError: () => toast.error(t("toast.error")),
  });

  const remove = useMutation({
    mutationFn: async () => {
      await deleteDocument({ kind: "contract", id, client: data!.client, leadId: data!.lead_id });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["contracts"] });
      toast.success("Kontrata u fshi.");
      navigate({ to: "/contracts" });
    },
    onError: () => toast.error(t("toast.error")),
  });

  if (!data) return <div className="text-muted-foreground">{t("common.loading")}</div>;

  const doc: DocData = {
    kind: "contract",
    id: data.id,
    title: data.title,
    client: data.client,
    client_legal_name: data.client_legal_name,
    contact_person: data.contact_person,
    client_address: data.client_address,
    client_email: data.client_email,
    client_phone: data.client_phone,
    client_tax_id: data.client_tax_id,
    intro: data.intro,
    terms: data.terms,
    status: data.status,
    vat_rate: Number(data.vat_rate),
    vat_enabled: data.vat_enabled,
    billing_cycle: data.billing_cycle,
    start_date: data.start_date,
    end_date: data.end_date,
    valid_until: data.valid_until,
    signer_name: data.signer_name,
    created_at: data.created_at,
    items: (data.contract_items ?? []).map((i) => ({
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

  async function copyLink() {
    const url = shareUrl("contract", data!.public_token);
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t("share.copied"));
    } catch {
      window.prompt(t("share.link"), url);
    }
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap print:hidden">
        <button
          onClick={() => navigate({ to: "/contracts" })}
          className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
        >
          <ArrowLeft className="h-4 w-4" /> {t("contract.back")}
        </button>
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={data.status} onValueChange={(v) => updStatus.mutate(v as ContractStatus)}>
            <SelectTrigger
              className="h-9 w-[160px] bg-muted/60 border-border rounded-full text-xs"
              aria-label={t("contract.status")}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CONTRACT_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {t(`cstatus.${s}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={copyLink}>
            <Link2 className="h-4 w-4 mr-1" /> {t("share.copy")}
          </Button>
          <Button
            variant="outline"
            onClick={() => navigate({ to: "/contracts/$id/edit", params: { id } })}
          >
            <Pencil className="h-4 w-4 mr-1" /> {t("common.edit")}
          </Button>
          <DeleteButton
            title="Ta fshij këtë kontratë?"
            description={`Kontrata për ${data.client} fshihet përgjithmonë, bashkë me lidhjen publike. Lead-i dhe propozimi nuk preken.`}
            pending={remove.isPending}
            onConfirm={() => remove.mutate()}
          />
          <Button onClick={() => window.print()} className="">
            <Printer className="h-4 w-4 mr-1" /> {t("contract.print")}
          </Button>
        </div>
      </div>

      <BrandDocument doc={doc} />
    </div>
  );
}
