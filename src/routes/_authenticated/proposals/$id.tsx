import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Printer, Link2 } from "lucide-react";
import { toast } from "sonner";
import { BrandDocument } from "@/components/brand-document";
import { shareUrl, type DocData } from "@/lib/documents";

const PROPOSAL_STATUSES = ["draft", "sent", "viewed", "accepted", "rejected"] as const;
type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const Route = createFileRoute("/_authenticated/proposals/$id")({
  head: () => ({
    meta: [
      { title: "Proposal — EB Services CRM" },
      { name: "description", content: "View, share and print a branded EB Services client proposal." },
      { property: "og:title", content: "Proposal — EB Services CRM" },
      { property: "og:description", content: "View, share and print a branded EB Services client proposal." },
      { property: "og:type", content: "article" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ProposalDetailPage,
});

function ProposalDetailPage() {
  const { id } = Route.useParams();
  const { t } = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const { data } = useQuery({
    queryKey: ["proposal", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("proposals")
        .select("*, proposal_items(*)")
        .eq("id", id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const updStatus = useMutation({
    mutationFn: async (status: ProposalStatus) => {
      const { error } = await supabase.from("proposals").update({ status }).eq("id", id);
      if (error) throw error;
      const { data: u } = await supabase.auth.getUser();
      if (u.user?.id) {
        await supabase.from("activities").insert({
          actor_id: u.user.id,
          entity_type: "proposal",
          entity_id: id,
          lead_id: data?.lead_id ?? null,
          kind: "proposal",
          action: "status_change",
          description: `Proposal "${data?.title ?? ""}" → ${status}`,
        });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["proposal", id] });
      qc.invalidateQueries({ queryKey: ["proposals"] });
      qc.invalidateQueries({ queryKey: ["recent-activity"] });
      toast.success(t("toast.saved"));
    },
    onError: () => toast.error(t("toast.error")),
  });

  if (!data) return <div className="text-muted-foreground">{t("common.loading")}</div>;

  const doc: DocData = {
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

  async function copyLink() {
    const url = shareUrl("proposal", data!.public_token);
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
          onClick={() => navigate({ to: "/proposals" })}
          className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
        >
          <ArrowLeft className="h-4 w-4" /> {t("prop.back")}
        </button>
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={data.status} onValueChange={(v) => updStatus.mutate(v as ProposalStatus)}>
            <SelectTrigger className="h-9 w-[170px] bg-white/5 border-white/10 rounded-full text-xs" aria-label={t("pstatus.label")}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROPOSAL_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{t(`pstatus.${s}`)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={copyLink}>
            <Link2 className="h-4 w-4 mr-1" /> {t("share.copy")}
          </Button>
          <Button onClick={() => window.print()} className="brand-gradient text-white border-0">
            <Printer className="h-4 w-4 mr-1" /> {t("prop.print")}
          </Button>
        </div>
      </div>

      <BrandDocument doc={doc} />
    </div>
  );
}
