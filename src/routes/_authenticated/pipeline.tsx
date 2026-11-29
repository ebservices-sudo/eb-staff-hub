import { createFileRoute, Link } from "@tanstack/react-router";
import { ScoreBadge } from "@/components/score-badge";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { toast } from "sonner";
import {
  LEAD_STAGES, fetchProfiles, fmtCurrency, fmtDate, logActivity, priorityColor, profileName,
  type Lead, type LeadStage,
} from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/pipeline")({
  head: () => ({
    meta: [
      { title: "Sales pipeline — EB Services CRM" },
      { name: "description", content: "Drag leads through every stage from new lead to won or lost." },
    ],
  }),
  component: PipelinePage,
});

function PipelinePage() {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const [dragging, setDragging] = useState<string | null>(null);

  const { data: leads = [] } = useQuery({
    queryKey: ["leads"],
    queryFn: async () =>
      ((await supabase.from("leads").select("*").order("created_at", { ascending: false })).data ?? []) as Lead[],
  });
  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles });

  const move = useMutation({
    mutationFn: async ({ lead, stage }: { lead: Lead; stage: LeadStage }) => {
      const { error } = await supabase.from("leads").update({ stage }).eq("id", lead.id);
      if (error) throw error;
      await logActivity({
        leadId: lead.id, kind: "status_change", action: "stage",
        description: `${t(`lstage.${lead.stage}`)} → ${t(`lstage.${stage}`)}`,
      });
    },
    onSuccess: () => { qc.invalidateQueries(); toast.success(t("toast.saved")); },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">{t("pipe.title")}</h1>
      <div className="flex gap-4 overflow-x-auto pb-4">
        {LEAD_STAGES.map((stage) => {
          // Hottest leads first in every column.
          const items = leads
            .filter((l) => l.stage === stage)
            .sort(
              (a, b) =>
                ((b as { lead_score?: number | null }).lead_score ?? -1) -
                ((a as { lead_score?: number | null }).lead_score ?? -1),
            );
          const total = items.reduce((a, l) => a + Number(l.deal_value), 0);
          return (
            <div
              key={stage}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                const lead = leads.find((l) => l.id === dragging);
                if (lead && lead.stage !== stage) move.mutate({ lead, stage });
                setDragging(null);
              }}
              className="w-[280px] shrink-0 glass-card p-3 flex flex-col gap-3"
            >
              <div className="flex items-center justify-between px-1">
                <div className="text-sm font-medium">{t(`lstage.${stage}`)}</div>
                <div className="text-xs text-muted-foreground">{items.length}</div>
              </div>
              <div className="text-xs text-muted-foreground px-1 -mt-2">{fmtCurrency(total, lang)}</div>
              <div className="space-y-2 min-h-[80px]">
                {items.map((l) => (
                  <Link
                    key={l.id}
                    to="/leads/$id"
                    params={{ id: l.id }}
                    draggable
                    onDragStart={() => setDragging(l.id)}
                    className="block rounded-lg border border-border bg-muted/60 p-3 hover:bg-muted transition cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-sm font-medium truncate">{l.name}</div>
                      <ScoreBadge
                        score={(l as { lead_score?: number | null }).lead_score}
                        tier={(l as { lead_tier?: string | null }).lead_tier}
                      />
                    </div>
                    <div className="text-xs text-muted-foreground truncate">{l.clinic || l.industry || "—"}</div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <span className="text-xs">{fmtCurrency(Number(l.deal_value), lang)}</span>
                      <span className={`text-[10px] px-2 py-0.5 rounded-full border ${priorityColor[l.priority]}`}>
                        {t(`prio.${l.priority}`)}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground truncate">
                      {profileName(profiles, l.assigned_to)}
                      {l.next_action_at ? ` · ${fmtDate(l.next_action_at)}` : ""}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
