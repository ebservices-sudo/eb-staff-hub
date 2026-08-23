import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ArrowLeft, Printer } from "lucide-react";
import { toast } from "sonner";

const PROPOSAL_STATUSES = ["draft", "sent", "viewed", "accepted", "rejected"] as const;
type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const Route = createFileRoute("/_authenticated/proposals/$id")({
  head: () => ({ meta: [{ title: "Proposal — EB Services CRM" }] }),
  component: ProposalDetailPage,
});

function ProposalDetailPage() {
  const { id } = Route.useParams();
  const { t, lang } = useT();
  const navigate = useNavigate();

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

  const qc = useQueryClient();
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

  const items = (data.proposal_items ?? []).slice().sort((a, b) => a.position - b.position);
  const total = items.reduce((a, i) => a + Number(i.quantity) * Number(i.unit_price), 0);
  const fmt = (n: number) =>
    new Intl.NumberFormat(lang === "sq" ? "sq-AL" : "en-US", { style: "currency", currency: "EUR" }).format(n);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between print:hidden">
        <button onClick={() => navigate({ to: "/proposals" })} className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
          <ArrowLeft className="h-4 w-4" /> {t("prop.back")}
        </button>
        <div className="flex items-center gap-2">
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
        <Button onClick={() => window.print()} className="brand-gradient text-white border-0">
          <Printer className="h-4 w-4 mr-1" /> {t("prop.print")}
        </Button>
        </div>
      </div>


      <div className="glass-card p-10 print:bg-white print:text-black print:shadow-none print:rounded-none print:border-0">
        <div className="flex items-start justify-between gap-6 pb-8 border-b border-white/10 print:border-black/20">
          <div>
            <div className="flex items-center gap-3">
              <div className="h-12 w-12 rounded-2xl brand-gradient flex items-center justify-center print:brand-gradient">
                <span className="text-white font-bold">EB</span>
              </div>
              <div>
                <div className="font-semibold text-lg">EB Services</div>
                <div className="text-sm text-muted-foreground print:text-black/60">AI receptionist for dental clinics</div>
              </div>
            </div>
          </div>
          <div className="text-right text-xs text-muted-foreground print:text-black/60">
            <div>{new Date(data.created_at).toLocaleDateString()}</div>
            {data.valid_until && <div className="mt-1">{t("prop.valid_until")}: {new Date(data.valid_until).toLocaleDateString()}</div>}
          </div>
        </div>

        <div className="mt-8">
          <div className="text-xs uppercase tracking-wider text-muted-foreground print:text-black/60">{t("prop.client")}</div>
          <div className="text-xl font-semibold mt-1">{data.client}</div>
        </div>

        <h1 className="mt-8 text-3xl font-semibold tracking-tight">{data.title}</h1>
        {data.intro && (
          <p className="mt-4 text-muted-foreground print:text-black/70 whitespace-pre-wrap leading-relaxed">{data.intro}</p>
        )}

        <div className="mt-10 rounded-2xl overflow-hidden border border-white/10 print:border-black/20">
          <table className="w-full text-sm">
            <thead className="bg-white/5 print:bg-black/5 text-xs uppercase tracking-wider text-muted-foreground print:text-black/60">
              <tr>
                <th className="text-left px-4 py-3 font-medium">{t("prop.description")}</th>
                <th className="text-right px-4 py-3 font-medium w-20">{t("prop.qty")}</th>
                <th className="text-right px-4 py-3 font-medium w-32">{t("prop.unit_price")}</th>
                <th className="text-right px-4 py-3 font-medium w-32">{t("prop.line_total")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 print:divide-black/10">
              {items.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-3">{i.description}</td>
                  <td className="px-4 py-3 text-right">{i.quantity}</td>
                  <td className="px-4 py-3 text-right">{fmt(Number(i.unit_price))}</td>
                  <td className="px-4 py-3 text-right font-medium">{fmt(Number(i.quantity) * Number(i.unit_price))}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-white/5 print:bg-black/5">
                <td colSpan={3} className="px-4 py-4 text-right text-sm uppercase tracking-wider text-muted-foreground print:text-black/70">{t("prop.total")}</td>
                <td className="px-4 py-4 text-right text-xl font-bold brand-text print:text-black">{fmt(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>

        <div className="mt-10 text-xs text-muted-foreground print:text-black/60 text-center">
          EB Services · ebservicesks.lovable.app
        </div>
      </div>
    </div>
  );
}
