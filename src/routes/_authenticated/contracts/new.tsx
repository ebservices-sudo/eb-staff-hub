import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";
import { ContractForm } from "@/components/contract-form";
import { ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/_authenticated/contracts/new")({
  head: () => ({
    meta: [
      { title: "New contract — EB Services CRM" },
      { name: "description", content: "Draft a branded EB Services contract with service plans, VAT and signatures." },
      { property: "og:title", content: "New contract — EB Services CRM" },
      { property: "og:description", content: "Draft a branded EB Services contract with service plans and VAT." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewContractPage,
});

function NewContractPage() {
  const { t } = useT();
  const navigate = useNavigate();
  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <button
        onClick={() => navigate({ to: "/contracts" })}
        className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
      >
        <ArrowLeft className="h-4 w-4" /> {t("contract.back")}
      </button>
      <h1 className="text-3xl font-semibold tracking-tight">{t("contract.new")}</h1>
      <ContractForm />
    </div>
  );
}
