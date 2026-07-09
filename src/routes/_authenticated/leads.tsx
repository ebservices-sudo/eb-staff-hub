import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { Database } from "@/integrations/supabase/types";

type LeadStatus = Database["public"]["Enums"]["lead_status"];
type LeadSource = Database["public"]["Enums"]["lead_source"];
type Lead = Database["public"]["Tables"]["leads"]["Row"];

export const Route = createFileRoute("/_authenticated/leads")({
  head: () => ({ meta: [{ title: "Leads — EB Services CRM" }] }),
  component: LeadsPage,
});

const STATUSES: LeadStatus[] = ["new", "contacted", "qualified", "lost"];
const SOURCES: LeadSource[] = ["instagram", "whatsapp", "referral", "website", "other"];

function LeadsPage() {
  const { t } = useT();
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<LeadStatus | "all">("all");
  const [open, setOpen] = useState(false);

  const { data: leads = [] } = useQuery({
    queryKey: ["leads"],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("*").order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const filtered = useMemo(
    () =>
      leads.filter(
        (l) =>
          (status === "all" || l.status === status) &&
          (search === "" || l.name.toLowerCase().includes(search.toLowerCase()))
      ),
    [leads, search, status]
  );

  const del = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("leads").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      toast.success(t("toast.deleted"));
    },
    onError: () => toast.error(t("toast.error")),
  });

  const statusColor: Record<LeadStatus, string> = {
    new: "bg-primary/20 text-primary border-primary/30",
    contacted: "bg-accent/20 text-accent border-accent/30",
    qualified: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
    lost: "bg-white/5 text-muted-foreground border-white/10",
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-3xl font-semibold tracking-tight">{t("leads.title")}</h1>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button className="brand-gradient text-white border-0 hover:opacity-90">
              <Plus className="h-4 w-4 mr-1" /> {t("leads.new")}
            </Button>
          </DialogTrigger>
          <LeadDialog onClose={() => setOpen(false)} />
        </Dialog>
      </div>

      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9 bg-white/5 border-white/10 rounded-2xl"
            placeholder={t("leads.search")}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={status} onValueChange={(v) => setStatus(v as LeadStatus | "all")}>
          <SelectTrigger className="w-[200px] bg-white/5 border-white/10 rounded-2xl">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("leads.filter_all")}</SelectItem>
            {STATUSES.map((s) => (
              <SelectItem key={s} value={s}>{t(`status.${s}`)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="glass-card overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-muted-foreground">{t("leads.empty")}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-muted-foreground bg-white/5">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">{t("leads.name")}</th>
                  <th className="text-left px-4 py-3 font-medium">{t("leads.clinic")}</th>
                  <th className="text-left px-4 py-3 font-medium">{t("leads.phone")}</th>
                  <th className="text-left px-4 py-3 font-medium">{t("leads.source")}</th>
                  <th className="text-left px-4 py-3 font-medium">{t("leads.status")}</th>
                  <th className="text-left px-4 py-3 font-medium">{t("leads.created")}</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-white/5">
                    <td className="px-4 py-3 font-medium">{l.name}</td>
                    <td className="px-4 py-3 text-muted-foreground">{l.clinic || "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{l.phone || "—"}</td>
                    <td className="px-4 py-3">{t(`source.${l.source}`)}</td>
                    <td className="px-4 py-3">
                      <StatusSelect lead={l} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {new Date(l.created_at).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          if (confirm(t("leads.delete_confirm"))) del.mutate(l.id);
                        }}
                        className="text-muted-foreground hover:text-destructive p-1"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function StatusSelect({ lead }: { lead: Lead }) {
  const { t } = useT();
  const qc = useQueryClient();
  const upd = useMutation({
    mutationFn: async (status: LeadStatus) => {
      const { error } = await supabase.from("leads").update({ status }).eq("id", lead.id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
    },
  });
  return (
    <Select value={lead.status} onValueChange={(v) => upd.mutate(v as LeadStatus)}>
      <SelectTrigger className="h-8 w-[140px] bg-white/5 border-white/10 rounded-full text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STATUSES.map((s) => (
          <SelectItem key={s} value={s}>{t(`status.${s}`)}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function LeadDialog({ onClose }: { onClose: () => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [form, setForm] = useState({
    name: "",
    clinic: "",
    phone: "",
    email: "",
    source: "other" as LeadSource,
    status: "new" as LeadStatus,
    notes: "",
  });

  const create = useMutation({
    mutationFn: async () => {
      const { data: user } = await supabase.auth.getUser();
      const { error } = await supabase.from("leads").insert({
        ...form,
        created_by: user.user?.id,
      });
      if (error) throw error;
      if (user.user?.id) {
        await supabase.from("activities").insert({
          actor_id: user.user.id,
          entity_type: "lead",
          action: "created",
          description: `New lead: ${form.name}`,
        });
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["leads"] });
      qc.invalidateQueries({ queryKey: ["dashboard-stats"] });
      qc.invalidateQueries({ queryKey: ["recent-activity"] });
      toast.success(t("toast.saved"));
      onClose();
    },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <DialogContent className="sm:max-w-lg glass-card border-white/10">
      <DialogHeader>
        <DialogTitle>{t("leads.new")}</DialogTitle>
      </DialogHeader>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("leads.name")}>
            <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </Field>
          <Field label={t("leads.clinic")}>
            <Input value={form.clinic} onChange={(e) => setForm({ ...form, clinic: e.target.value })} />
          </Field>
          <Field label={t("leads.phone")}>
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </Field>
          <Field label={t("leads.email")}>
            <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </Field>
          <Field label={t("leads.source")}>
            <Select value={form.source} onValueChange={(v) => setForm({ ...form, source: v as LeadSource })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {SOURCES.map((s) => (
                  <SelectItem key={s} value={s}>{t(`source.${s}`)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label={t("leads.status")}>
            <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as LeadStatus })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>{t(`status.${s}`)}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        </div>
        <Field label={t("leads.notes")}>
          <Textarea rows={3} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
        </Field>
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={onClose}>{t("common.cancel")}</Button>
          <Button type="submit" disabled={create.isPending} className="brand-gradient text-white border-0">
            {t("leads.save")}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5 col-span-1">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
