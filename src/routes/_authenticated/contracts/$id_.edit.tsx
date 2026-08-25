import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { ContractForm, type ContractFormValues, type ContractItemForm } from "@/components/contract-form";
import { ArrowLeft } from "lucide-react";
import type { ContractStatus } from "@/lib/documents";

export const Route = createFileRoute("/_authenticated/contracts/$id_/edit")({
  head: () => ({
    meta: [
      { title: "Edit contract — EB Services CRM" },
      { name: "description", content: "Update client details, services, VAT and terms on an EB Services contract." },
      { property: "og:title", content: "Edit contract — EB Services CRM" },
      { property: "og:description", content: "Update client details, services, VAT and terms." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: EditContractPage,
});

function EditContractPage() {
  const { id } = Route.useParams();
  const { t } = useT();
  const navigate = useNavigate();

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

  if (!data) return <div className="text-muted-foreground">{t("common.loading")}</div>;

  const initial: ContractFormValues = {
    id: data.id,
    lead_id: data.lead_id ?? "",
    client: data.client,
    client_legal_name: data.client_legal_name ?? "",
    contact_person: data.contact_person ?? "",
    client_address: data.client_address ?? "",
    client_email: data.client_email ?? "",
    client_phone: data.client_phone ?? "",
    client_tax_id: data.client_tax_id ?? "",
    title: data.title,
    intro: data.intro ?? "",
    terms: data.terms ?? "",
    plan: data.plan ?? "",
    status: data.status as ContractStatus,
    vat_enabled: data.vat_enabled,
    vat_rate: String(data.vat_rate),
    billing_cycle: data.billing_cycle,
    start_date: data.start_date ?? "",
    end_date: data.end_date ?? "",
    valid_until: data.valid_until ?? "",
    signer_name: data.signer_name ?? "",
  };

  const initialItems: ContractItemForm[] = (data.contract_items ?? [])
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((i) => ({
      group_label: i.group_label ?? "",
      plan_label: i.plan_label ?? "",
      description: i.description,
      includes: i.includes ?? "",
      period: i.period ?? "",
      quantity: String(i.quantity),
      unit_price: String(i.unit_price),
    }));

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <button
        onClick={() => navigate({ to: "/contracts/$id", params: { id } })}
        className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
      >
        <ArrowLeft className="h-4 w-4" /> {t("contract.back")}
      </button>
      <h1 className="text-3xl font-semibold tracking-tight">{t("contract.edit")}</h1>
      <ContractForm initial={initial} initialItems={initialItems} />
    </div>
  );
}
