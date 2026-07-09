import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, Calendar } from "lucide-react";
import { toast } from "sonner";
import type { Database } from "@/integrations/supabase/types";

type DealStage = Database["public"]["Enums"]["deal_stage"];
type Deal = Database["public"]["Tables"]["deals"]["Row"];
type Lead = Database["public"]["Tables"]["leads"]["Row"];

export const Route = createFileRoute("/_authenticated/deals")({
  head: () => ({ meta: [{ title: "Deals — EB Services CRM" }] }),
  component: DealsPage,
});

const STAGES: DealStage[] = ["discovery", "proposal_sent", "negotiation", "won", "lost"];

function DealsPage() {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  const { data: deals = [] } = useQuery({
    queryKey: ["deals"],
    queryFn: async () => {
      const { data, error } = await supabase.from("deals").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const move = useMutation({
    mutationFn: async ({ id, stage }: { id: string; stage: DealStage }) => {
      const { error } = await supabase.from("deals").update({ stage }).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deals"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
  });

  const fmt = (n: number) =>
    new Intl.NumberFormat(lang === "sq" ? "sq-AL" : "en-US", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <h1 className="text-3xl font-semibold tracking-tight">{t("deals.title")}</h1>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="brand-gradient text-white border-0 hover:opacity-90">
              <Plus className="h-4 w-4 mr-1" /> {t("deals.new")}
            </Button>
          </DialogTrigger>
          <DealDialog onClose={() => setOpen(false)} />
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
        {STAGES.map((stage) => {
          const stageDeals = deals.filter((d) => d.stage === stage);
          const total = stageDeals.reduce((a, d) => a + Number(d.value), 0);
          return (
            <div
              key={stage}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("text/deal");
                if (id) move.mutate({ id, stage });
              }}
              className="glass-card p-3 min-h-[400px] flex flex-col"
            >
              <div className="px-2 pb-3 flex items-center justify-between">
                <div>
                  <div className="text-xs uppercase tracking-wider text-muted-foreground">{t(`stage.${stage}`)}</div>
                  <div className="text-sm font-medium mt-0.5">{stageDeals.length} · {fmt(total)}</div>
                </div>
                <div className="h-1.5 w-1.5 rounded-full brand-gradient" />
              </div>
              <div className="flex-1 space-y-2 overflow-y-auto">
                {stageDeals.map((d) => (
                  <DealCard key={d.id} deal={d} fmt={fmt} />
                ))}
                {stageDeals.length === 0 && (
                  <div className="text-xs text-muted-foreground text-center py-6">—</div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DealCard({ deal, fmt }: { deal: Deal; fmt: (n: number) => string }) {
  const qc = useQueryClient();
  const { t } = useT();
  const del = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("deals").delete().eq("id", deal.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deals"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success(t("toast.deleted"));
    },
  });
  return (
    <div
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/deal", deal.id)}
      className="group rounded-2xl bg-white/5 hover:bg-white/10 border border-white/5 p-3 cursor-grab active:cursor-grabbing transition"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="font-medium text-sm truncate">{deal.client}</div>
        <button onClick={() => del.mutate()} className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="mt-2 text-lg font-semibold brand-text">{fmt(Number(deal.value))}</div>
      {deal.expected_close_date && (
        <div className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
          <Calendar className="h-3 w-3" />
          {new Date(deal.expected_close_date).toLocaleDateString()}
        </div>
      )}
    </div>
  );
}

function DealDialog({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    client: "",
    value: "",
    stage: "discovery" as DealStage,
    expected_close_date: "",
    lead_id: "" as string,
  });

  const { data: leads = [] } = useQuery({
    queryKey: ["leads-min"],
    queryFn: async () => {
      const { data } = await supabase.from("leads").select("id,name,clinic").order("name");
      return (data ?? []) as Pick<Lead, "id" | "name" | "clinic">[];
    },
  });

  const create = useMutation({
    mutationFn: async () => {
      const { data: user } = await supabase.auth.getUser();
      const { error } = await supabase.from("deals").insert({
        client: form.client,
        value: Number(form.value) || 0,
        stage: form.stage,
        expected_close_date: form.expected_close_date || null,
        lead_id: form.lead_id || null,
        created_by: user.user?.id,
      });
      if (error) throw error;
      if (user.user?.id) {
        await supabase.from("activities").insert({
          actor_id: user.user.id,
          entity_type: "deal",
          action: "created",
          description: `New deal: ${form.client}`,
        });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["deals"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      qc.invalidateQueries({ queryKey: ["recent-activity"] });
      toast.success(t("toast.saved"));
      onClose();
    },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <DialogContent className="glass-card border-white/10 sm:max-w-lg">
      <DialogHeader><DialogTitle>{t("deals.new")}</DialogTitle></DialogHeader>
      <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5 col-span-2">
            <Label className="text-xs text-muted-foreground">{t("deals.client")}</Label>
            <Input required value={form.client} onChange={(e) => setForm({ ...form, client: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">{t("deals.value")} (€)</Label>
            <Input type="number" step="0.01" required value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">{t("deals.close_date")}</Label>
            <Input type="date" value={form.expected_close_date} onChange={(e) => setForm({ ...form, expected_close_date: e.target.value })} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">{t("leads.status")}</Label>
            <Select value={form.stage} onValueChange={(v) => setForm({ ...form, stage: v as DealStage })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {STAGES.map((s) => <SelectItem key={s} value={s}>{t(`stage.${s}`)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">{t("deals.lead")}</Label>
            <Select value={form.lead_id || "none"} onValueChange={(v) => setForm({ ...form, lead_id: v === "none" ? "" : v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">—</SelectItem>
                {leads.map((l) => (
                  <SelectItem key={l.id} value={l.id}>{l.name}{l.clinic ? ` (${l.clinic})` : ""}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={create.isPending} className="brand-gradient text-white border-0">
            {t("common.save")}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}
