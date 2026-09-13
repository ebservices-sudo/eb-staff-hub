import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Phone, Plus, Search, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { useRole } from "@/lib/use-role";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { LeadFormDialog } from "@/components/lead-form-dialog";
import { CallDialog } from "@/components/call-dialog";
import { cn } from "@/lib/utils";
import {
  LEAD_STAGES, OPEN_STAGES, dueBucket, fetchProfiles, fmtDate, fmtDateTime, logActivity, profileName, stageColor, telHref,
  type Lead, type LeadStage,
} from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/leads/")({
  head: () => ({
    meta: [
      { title: "Businesses — EB Services CRM" },
      { name: "description", content: "Every business you contact, with status, next follow-up and last contact." },
    ],
  }),
  component: LeadsPage,
});

type SortKey = "newest" | "name" | "next" | "last";
type FollowFilter = "all" | "overdue" | "none";

function LeadsPage() {
  const { t } = useT();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { isOwner } = useRole();
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState<LeadStage | "all" | "open">("open");
  const [industry, setIndustry] = useState("all");
  const [owner, setOwner] = useState("all");
  const [follow, setFollow] = useState<FollowFilter>("all");
  const [sort, setSort] = useState<SortKey>("newest");
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const [callLead, setCallLead] = useState<Lead | null>(null);

  const { data: leads = [], isLoading } = useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data as Lead[];
    },
  });
  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles });

  const industries = useMemo(
    () => Array.from(new Set(leads.map((l) => l.industry?.trim()).filter(Boolean) as string[])).sort(),
    [leads],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = q.replace(/\D/g, "");
    const rows = leads.filter((l) => {
      if (stage === "open" ? !OPEN_STAGES.includes(l.stage) : stage !== "all" && l.stage !== stage) return false;
      if (industry !== "all" && l.industry?.trim() !== industry) return false;
      if (owner !== "all" && (l.assigned_to ?? "none") !== owner) return false;
      if (follow === "overdue" && dueBucket(l.next_action_at) !== "overdue") return false;
      if (follow === "none" && l.next_action_at) return false;
      if (!q) return true;
      if (qDigits.length >= 3 && l.phone?.replace(/\D/g, "").includes(qDigits)) return true;
      return [l.name, l.contact_person, l.email, l.industry, l.address, l.clinic]
        .some((v) => v?.toLowerCase().includes(q));
    });
    const far = "9999";
    return rows.sort((a, b) => {
      switch (sort) {
        case "name": return a.name.localeCompare(b.name);
        case "next": return (a.next_action_at ?? far).localeCompare(b.next_action_at ?? far);
        case "last": return (b.last_contacted_at ?? "").localeCompare(a.last_contacted_at ?? "");
        default: return b.created_at.localeCompare(a.created_at);
      }
    });
  }, [leads, search, stage, industry, owner, follow, sort]);

  // Only act on selected rows that are still visible.
  const visibleSelected = selected.filter((id) => filtered.some((l) => l.id === id));

  const bulk = useMutation({
    mutationFn: async (op: { type: "stage"; value: LeadStage } | { type: "assign"; value: string } | { type: "delete" }) => {
      const ids = visibleSelected;
      if (op.type === "delete") {
        const { error } = await supabase.from("leads").delete().in("id", ids);
        if (error) throw error;
        return;
      }
      const patch = op.type === "stage" ? { stage: op.value } : { assigned_to: op.value === "none" ? null : op.value };
      const { error } = await supabase.from("leads").update(patch).in("id", ids);
      if (error) throw error;
      if (op.type === "stage") {
        for (const id of ids) {
          await logActivity({ leadId: id, kind: "status_change", action: "stage", description: `→ ${t(`lstage.${op.value}`)}` });
        }
      }
    },
    onSuccess: () => { setSelected([]); qc.invalidateQueries(); toast.success(t("toast.saved")); },
    onError: () => toast.error(t("toast.error")),
  });

  const allChecked = filtered.length > 0 && visibleSelected.length === filtered.length;
  const showOwner = profiles.length > 1;

  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("leads.title")}</h1>
          <p className="text-sm text-muted-foreground">{filtered.length} / {leads.length}</p>
        </div>
        <Button onClick={() => setOpen(true)}>
          <Plus /> {t("leads.new")}
        </Button>
      </div>
      <LeadFormDialog open={open} onOpenChange={setOpen} onCreated={(id) => navigate({ to: "/leads/$id", params: { id } })} />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="bg-card pl-9" placeholder={t("leads.search")} value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <Select value={stage} onValueChange={(v) => setStage(v as LeadStage | "all" | "open")}>
          <SelectTrigger className="w-[170px] bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="open">{t("leads.filter.open")}</SelectItem>
            <SelectItem value="all">{t("leads.filter.all_status")}</SelectItem>
            {LEAD_STAGES.map((s) => <SelectItem key={s} value={s}>{t(`lstage.${s}`)}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={follow} onValueChange={(v) => setFollow(v as FollowFilter)}>
          <SelectTrigger className="w-[180px] bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("leads.filter.any_followup")}</SelectItem>
            <SelectItem value="overdue">{t("fu.tab.overdue")}</SelectItem>
            <SelectItem value="none">{t("leads.filter.no_followup")}</SelectItem>
          </SelectContent>
        </Select>
        {industries.length > 0 && (
          <Select value={industry} onValueChange={setIndustry}>
            <SelectTrigger className="w-[170px] bg-card"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("leads.filter.all_industries")}</SelectItem>
              {industries.map((i) => <SelectItem key={i} value={i}>{i}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        {showOwner && (
          <Select value={owner} onValueChange={setOwner}>
            <SelectTrigger className="w-[170px] bg-card"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("fu.scope.all")}</SelectItem>
              <SelectItem value="none">{t("lead.unassigned")}</SelectItem>
              {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Select value={sort} onValueChange={(v) => setSort(v as SortKey)}>
          <SelectTrigger className="w-[170px] bg-card sm:ml-auto"><SelectValue /></SelectTrigger>
          <SelectContent>
            {(["newest", "name", "next", "last"] as SortKey[]).map((s) => (
              <SelectItem key={s} value={s}>{t(`leads.sort.${s}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {visibleSelected.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border bg-card px-3 py-2">
          <span className="text-sm text-muted-foreground">{visibleSelected.length} {t("common.selected")}</span>
          <Select value="" onValueChange={(v) => bulk.mutate({ type: "stage", value: v as LeadStage })}>
            <SelectTrigger className="h-8 w-[170px]"><SelectValue placeholder={t("common.bulk_stage")} /></SelectTrigger>
            <SelectContent>
              {LEAD_STAGES.map((s) => <SelectItem key={s} value={s}>{t(`lstage.${s}`)}</SelectItem>)}
            </SelectContent>
          </Select>
          {showOwner && (
            <Select value="" onValueChange={(v) => bulk.mutate({ type: "assign", value: v })}>
              <SelectTrigger className="h-8 w-[170px]"><SelectValue placeholder={t("common.bulk_assign")} /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{t("lead.unassigned")}</SelectItem>
                {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          {isOwner && (
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive"
              onClick={() => { if (confirm(t("leads.delete_confirm"))) bulk.mutate({ type: "delete" }); }}
            >
              <Trash2 /> {t("common.bulk_delete")}
            </Button>
          )}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="w-10 px-3 py-2.5">
                <Checkbox checked={allChecked} onCheckedChange={(c) => setSelected(c ? filtered.map((l) => l.id) : [])} />
              </th>
              <th className="px-3 py-2.5 font-medium">{t("calls.business")}</th>
              <th className="px-3 py-2.5 font-medium">{t("biz.contact")}</th>
              <th className="px-3 py-2.5 font-medium">{t("biz.status")}</th>
              <th className="px-3 py-2.5 font-medium">{t("call.next_follow_up")}</th>
              <th className="px-3 py-2.5 font-medium">{t("lead.last_contact")}</th>
              {showOwner && <th className="px-3 py-2.5 font-medium">{t("lead.assigned")}</th>}
              <th className="w-12 px-3 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              <tr><td colSpan={8} className="px-4 py-6 text-muted-foreground">{t("common.loading")}</td></tr>
            ) : filtered.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-6 text-muted-foreground">{t("leads.empty")}</td></tr>
            ) : (
              filtered.map((l) => {
                const bucket = dueBucket(l.next_action_at);
                const openStage = OPEN_STAGES.includes(l.stage);
                return (
                  <tr key={l.id} className="hover:bg-muted/40">
                    <td className="px-3 py-2.5">
                      <Checkbox
                        checked={selected.includes(l.id)}
                        onCheckedChange={(c) => setSelected((s) => (c ? [...s, l.id] : s.filter((x) => x !== l.id)))}
                      />
                    </td>
                    <td className="px-3 py-2.5">
                      <Link to="/leads/$id" params={{ id: l.id }} className="font-medium hover:underline">{l.name}</Link>
                      <div className="text-xs text-muted-foreground">{[l.industry, l.address].filter(Boolean).join(" · ") || "—"}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div>{l.contact_person || "—"}</div>
                      {l.phone && <a href={telHref(l.phone)} className="text-xs text-muted-foreground hover:underline">{l.phone}</a>}
                    </td>
                    <td className="px-3 py-2.5">
                      <span className={cn("whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium", stageColor[l.stage])}>
                        {t(`lstage.${l.stage}`)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5">
                      {l.next_action_at ? (
                        <div className={cn(bucket === "overdue" && "font-medium text-red-600")}>
                          {fmtDateTime(l.next_action_at)}
                          {l.next_action && <div className="max-w-[180px] truncate text-xs text-muted-foreground">{l.next_action}</div>}
                        </div>
                      ) : openStage ? (
                        <span className="text-xs text-amber-700">{t("leads.no_followup")}</span>
                      ) : "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{fmtDate(l.last_contacted_at)}</td>
                    {showOwner && <td className="whitespace-nowrap px-3 py-2.5 text-muted-foreground">{profileName(profiles, l.assigned_to)}</td>}
                    <td className="px-3 py-2.5 text-right">
                      <Button size="icon" variant="ghost" className="h-8 w-8" title={t("call.log")} onClick={() => setCallLead(l)}>
                        <Phone />
                      </Button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {callLead && (
        <CallDialog
          leadId={callLead.id}
          leadName={callLead.name}
          leadStage={callLead.stage}
          open={!!callLead}
          onOpenChange={(v) => { if (!v) setCallLead(null); }}
        />
      )}
    </div>
  );
}
