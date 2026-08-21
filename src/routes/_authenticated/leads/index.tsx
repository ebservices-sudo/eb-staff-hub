import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Search, Trash2, ArrowRight, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { LeadFormDialog } from "@/components/lead-form-dialog";
import {
  LEAD_STAGES, PRIORITIES, SOURCES, dueBucket, fetchProfiles, fmtCurrency, fmtDate, logActivity,
  priorityColor, profileName, stageColor, type Lead, type LeadStage,
} from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/leads/")({
  head: () => ({
    meta: [
      { title: "Leads — EB Services CRM" },
      { name: "description", content: "Manage every lead, its stage, owner and next action in one place." },
    ],
  }),
  component: LeadsPage,
});

type SortKey = "newest" | "oldest" | "value" | "score" | "name";

function LeadsPage() {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState<LeadStage | "all">("all");
  const [priority, setPriority] = useState<string>("all");
  const [source, setSource] = useState<string>("all");
  const [owner, setOwner] = useState<string>("all");
  const [tag, setTag] = useState<string>("all");
  const [sort, setSort] = useState<SortKey>("newest");
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState(false);

  const { data: leads = [] } = useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Lead[];
    },
  });
  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles });

  const allTags = useMemo(
    () => Array.from(new Set(leads.flatMap((l) => l.tags ?? []))).sort(),
    [leads]
  );

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    const rows = leads.filter((l) => {
      if (stage !== "all" && l.stage !== stage) return false;
      if (priority !== "all" && l.priority !== priority) return false;
      if (source !== "all" && l.source !== source) return false;
      if (owner !== "all" && (l.assigned_to ?? "none") !== owner) return false;
      if (tag !== "all" && !(l.tags ?? []).includes(tag)) return false;
      if (!q) return true;
      return [l.name, l.clinic, l.phone, l.email, l.contact_person, l.industry]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
    const sorted = [...rows];
    sorted.sort((a, b) => {
      switch (sort) {
        case "oldest": return a.created_at.localeCompare(b.created_at);
        case "value": return Number(b.deal_value) - Number(a.deal_value);
        case "score": return (b.score ?? 0) - (a.score ?? 0);
        case "name": return a.name.localeCompare(b.name);
        default: return b.created_at.localeCompare(a.created_at);
      }
    });
    return sorted;
  }, [leads, search, stage, priority, source, owner, tag, sort]);

  const bulk = useMutation({
    mutationFn: async (op: { type: "stage"; value: LeadStage } | { type: "assign"; value: string } | { type: "delete" }) => {
      if (op.type === "delete") {
        const { error } = await supabase.from("leads").delete().in("id", selected);
        if (error) throw error;
        return;
      }
      const patch = op.type === "stage" ? { stage: op.value } : { assigned_to: op.value === "none" ? null : op.value };
      const { error } = await supabase.from("leads").update(patch).in("id", selected);
      if (error) throw error;
      for (const id of selected) {
        await logActivity({
          leadId: id,
          kind: op.type === "stage" ? "status_change" : "edit",
          action: op.type,
          description: op.type === "stage" ? `Stage → ${op.value}` : "Reassigned",
        });
      }
    },
    onSuccess: () => {
      setSelected([]);
      qc.invalidateQueries();
      toast.success(t("toast.saved"));
    },
    onError: () => toast.error(t("toast.error")),
  });

  const allChecked = filtered.length > 0 && selected.length === filtered.length;

  return (
    <div className="space-y-6 max-w-[1400px] mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <h1 className="text-3xl font-semibold tracking-tight">{t("leads.title")}</h1>
        <Button className="brand-gradient text-white border-0 hover:opacity-90" onClick={() => setOpen(true)}>
          <Plus className="h-4 w-4 mr-1" /> {t("leads.new")}
        </Button>
      </div>
      <LeadFormDialog open={open} onOpenChange={setOpen} />

      <div className="flex gap-3 flex-wrap items-center">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9 bg-white/5 border-white/10 rounded-2xl"
            placeholder={t("leads.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Filter value={stage} onChange={(v) => setStage(v as LeadStage | "all")} label={t("lead.stage")}
          options={LEAD_STAGES.map((s) => ({ value: s, label: t(`lstage.${s}`) }))} allLabel={t("common.all")} />
        <Filter value={priority} onChange={setPriority} label={t("lead.priority")}
          options={PRIORITIES.map((p) => ({ value: p, label: t(`prio.${p}`) }))} allLabel={t("common.all")} />
        <Filter value={source} onChange={setSource} label={t("leads.source")}
          options={SOURCES.map((s) => ({ value: s, label: t(`source.${s}`) }))} allLabel={t("common.all")} />
        <Filter value={owner} onChange={setOwner} label={t("lead.assigned")}
          options={[{ value: "none", label: t("lead.unassigned") }, ...profiles.map((p) => ({ value: p.id, label: p.full_name || p.email }))]}
          allLabel={t("common.all")} />
        {allTags.length > 0 && (
          <Filter value={tag} onChange={setTag} label={t("lead.tags")}
            options={allTags.map((x) => ({ value: x, label: x }))} allLabel={t("common.all")} />
        )}
        <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
          <SelectTrigger className="w-[150px] bg-white/5 border-white/10 rounded-2xl"><SelectValue /></SelectTrigger>
          <SelectContent>
            {(["newest", "oldest", "value", "score", "name"] as SortKey[]).map((s) => (
              <SelectItem key={s} value={s}>{t(`sort.${s}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {selected.length > 0 && (
        <div className="glass-card p-3 flex items-center gap-3 flex-wrap">
          <span className="text-sm text-muted-foreground">{selected.length} {t("common.selected")}</span>
          <Select onValueChange={(v) => bulk.mutate({ type: "stage", value: v as LeadStage })}>
            <SelectTrigger className="w-[180px] h-9 bg-white/5 border-white/10 rounded-xl">
              <SelectValue placeholder={t("common.bulk_stage")} />
            </SelectTrigger>
            <SelectContent>
              {LEAD_STAGES.map((s) => <SelectItem key={s} value={s}>{t(`lstage.${s}`)}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select onValueChange={(v) => bulk.mutate({ type: "assign", value: v })}>
            <SelectTrigger className="w-[180px] h-9 bg-white/5 border-white/10 rounded-xl">
              <SelectValue placeholder={t("common.bulk_assign")} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t("lead.unassigned")}</SelectItem>
              {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>)}
            </SelectContent>
          </Select>
          <Button variant="ghost" className="text-destructive h-9"
            onClick={() => { if (confirm(t("leads.delete_confirm"))) bulk.mutate({ type: "delete" }); }}>
            <Trash2 className="h-4 w-4 mr-1" /> {t("common.bulk_delete")}
          </Button>
        </div>
      )}

      <div className="glass-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">{t("leads.empty")}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-muted-foreground bg-white/5">
                <tr>
                  <th className="px-3 py-3">
                    <Checkbox checked={allChecked}
                      onCheckedChange={(c) => setSelected(c ? filtered.map((l) => l.id) : [])} />
                  </th>
                  <th className="text-left px-4 py-3 font-medium">{t("leads.name")}</th>
                  <th className="text-left px-4 py-3 font-medium">{t("lead.stage")}</th>
                  <th className="text-left px-4 py-3 font-medium">{t("lead.priority")}</th>
                  <th className="text-left px-4 py-3 font-medium">{t("lead.assigned")}</th>
                  <th className="text-left px-4 py-3 font-medium">{t("lead.deal_value")}</th>
                  <th className="text-left px-4 py-3 font-medium">{t("lead.score")}</th>
                  <th className="text-left px-4 py-3 font-medium">{t("lead.next_action")}</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((l) => {
                  const bucket = dueBucket(l.next_action_at);
                  return (
                    <tr key={l.id} className="hover:bg-white/5">
                      <td className="px-3 py-3">
                        <Checkbox checked={selected.includes(l.id)}
                          onCheckedChange={(c) =>
                            setSelected((s) => (c ? [...s, l.id] : s.filter((x) => x !== l.id)))} />
                      </td>
                      <td className="px-4 py-3">
                        <Link to="/leads/$id" params={{ id: l.id }} className="font-medium hover:text-primary">
                          {l.name}
                        </Link>
                        <div className="text-xs text-muted-foreground">{l.clinic || l.industry || "—"}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2.5 py-1 rounded-full border ${stageColor[l.stage]}`}>
                          {t(`lstage.${l.stage}`)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2.5 py-1 rounded-full border ${priorityColor[l.priority]}`}>
                          {t(`prio.${l.priority}`)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">{profileName(profiles, l.assigned_to)}</td>
                      <td className="px-4 py-3">{fmtCurrency(Number(l.deal_value), lang)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-16 rounded-full bg-white/10 overflow-hidden">
                            <div className="h-full brand-gradient" style={{ width: `${l.score ?? 0}%` }} />
                          </div>
                          <span className="text-xs text-muted-foreground">{l.score ?? 0}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {l.next_action ? (
                          <div className={bucket === "overdue" ? "text-rose-300" : ""}>
                            <div className="flex items-center gap-1 text-xs">
                              {bucket === "overdue" && <AlertTriangle className="h-3 w-3" />}
                              {l.next_action}
                            </div>
                            <div className="text-xs text-muted-foreground">{fmtDate(l.next_action_at)}</div>
                          </div>
                        ) : (
                          <span className="text-xs text-amber-300">{t("lead.no_next_action")}</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link to="/leads/$id" params={{ id: l.id }} className="text-muted-foreground hover:text-primary inline-flex">
                          <ArrowRight className="h-4 w-4" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function Filter({
  value, onChange, label, options, allLabel,
}: {
  value: string; onChange: (v: string) => void; label: string;
  options: { value: string; label: string }[]; allLabel: string;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-[165px] bg-white/5 border-white/10 rounded-2xl">
        <SelectValue placeholder={label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{label}: {allLabel}</SelectItem>
        {options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
