import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import {
  Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import {
  LEAD_STAGES, PRIORITIES, SOURCES, LOST_REASONS, computeScore, currentUserId, fetchProfiles, logActivity,
  type Lead, type LeadPriority, type LeadSource, type LeadStage,
} from "@/lib/crm";

type FormState = {
  name: string; clinic: string; contact_person: string; phone: string; email: string;
  website: string; address: string; industry: string; source: LeadSource; stage: LeadStage;
  priority: LeadPriority; deal_value: string; tags: string; notes: string;
  assigned_to: string; next_action: string; next_action_at: string; lost_reason: string;
};

function toForm(lead?: Lead | null): FormState {
  return {
    name: lead?.name ?? "",
    clinic: lead?.clinic ?? "",
    contact_person: lead?.contact_person ?? "",
    phone: lead?.phone ?? "",
    email: lead?.email ?? "",
    website: lead?.website ?? "",
    address: lead?.address ?? "",
    industry: lead?.industry ?? "",
    source: (lead?.source ?? "other") as LeadSource,
    stage: (lead?.stage ?? "new_lead") as LeadStage,
    priority: (lead?.priority ?? "medium") as LeadPriority,
    deal_value: String(lead?.deal_value ?? 0),
    tags: (lead?.tags ?? []).join(", "),
    notes: lead?.notes ?? "",
    assigned_to: lead?.assigned_to ?? "none",
    next_action: lead?.next_action ?? "",
    next_action_at: lead?.next_action_at ? new Date(lead.next_action_at).toISOString().slice(0, 16) : "",
    lost_reason: lead?.lost_reason ?? "",
  };
}

export function LeadFormDialog({
  lead, open, onOpenChange,
}: { lead?: Lead | null; open: boolean; onOpenChange: (v: boolean) => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(toForm(lead));
  const [seed, setSeed] = useState(lead?.id ?? "new");
  if (open && seed !== (lead?.id ?? "new")) {
    setSeed(lead?.id ?? "new");
    setForm(toForm(lead));
  }

  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles });

  const save = useMutation({
    mutationFn: async () => {
      const uid = await currentUserId();
      const payload = {
        name: form.name,
        clinic: form.clinic || null,
        contact_person: form.contact_person || null,
        phone: form.phone || null,
        email: form.email || null,
        website: form.website || null,
        address: form.address || null,
        industry: form.industry || null,
        source: form.source,
        stage: form.stage,
        status: (form.stage === "won" ? "qualified" : form.stage === "lost" ? "lost" : form.stage === "new_lead" ? "new" : "contacted") as Lead["status"],
        priority: form.priority,
        deal_value: Number(form.deal_value) || 0,
        tags: form.tags.split(",").map((s) => s.trim()).filter(Boolean),
        notes: form.notes || null,
        assigned_to: form.assigned_to === "none" ? null : form.assigned_to,
        next_action: form.next_action || null,
        next_action_at: form.next_action_at ? new Date(form.next_action_at).toISOString() : null,
        lost_reason: form.stage === "lost" ? form.lost_reason || null : null,
      };
      const score = computeScore({ ...payload } as Partial<Lead>);

      if (lead) {
        const { error } = await supabase.from("leads").update({ ...payload, score }).eq("id", lead.id);
        if (error) throw error;
        const changes: string[] = [];
        (Object.keys(payload) as (keyof typeof payload)[]).forEach((k) => {
          const before = JSON.stringify((lead as Record<string, unknown>)[k] ?? null);
          const after = JSON.stringify(payload[k] ?? null);
          if (before !== after) changes.push(String(k));
        });
        if (lead.stage !== payload.stage) {
          await logActivity({
            leadId: lead.id, kind: "status_change", action: "stage",
            description: `${lead.stage} → ${payload.stage}${payload.lost_reason ? ` (${payload.lost_reason})` : ""}`,
          });
        }
        const other = changes.filter((c) => c !== "stage");
        if (other.length) {
          await logActivity({
            leadId: lead.id, kind: "edit", action: "updated",
            description: `Updated: ${other.join(", ")}`,
          });
        }
        return lead.id;
      }

      const { data, error } = await supabase
        .from("leads")
        .insert({ ...payload, score, created_by: uid, assigned_to: payload.assigned_to ?? uid })
        .select("id")
        .single();
      if (error) throw error;
      await logActivity({ leadId: data.id, kind: "note", action: "created", description: `Lead created: ${payload.name}` });
      return data.id;
    },
    onSuccess: () => {
      qc.invalidateQueries();
      toast.success(t("toast.saved"));
      onOpenChange(false);
    },
    onError: () => toast.error(t("toast.error")),
  });

  const set = (k: keyof FormState) => (v: string) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl glass-card border-white/10 max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{lead ? t("common.edit") : t("leads.new")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <Field label={t("leads.name")}>
              <Input required value={form.name} onChange={(e) => set("name")(e.target.value)} />
            </Field>
            <Field label={t("leads.clinic")}>
              <Input value={form.clinic} onChange={(e) => set("clinic")(e.target.value)} />
            </Field>
            <Field label={t("lead.contact_person")}>
              <Input value={form.contact_person} onChange={(e) => set("contact_person")(e.target.value)} />
            </Field>
            <Field label={t("lead.industry")}>
              <Input value={form.industry} onChange={(e) => set("industry")(e.target.value)} />
            </Field>
            <Field label={t("leads.phone")}>
              <Input value={form.phone} onChange={(e) => set("phone")(e.target.value)} />
            </Field>
            <Field label={t("leads.email")}>
              <Input type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} />
            </Field>
            <Field label={t("lead.website")}>
              <Input value={form.website} onChange={(e) => set("website")(e.target.value)} />
            </Field>
            <Field label={t("lead.address")}>
              <Input value={form.address} onChange={(e) => set("address")(e.target.value)} />
            </Field>
            <Field label={t("leads.source")}>
              <Select value={form.source} onValueChange={(v) => set("source")(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SOURCES.map((s) => <SelectItem key={s} value={s}>{t(`source.${s}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("lead.stage")}>
              <Select value={form.stage} onValueChange={(v) => set("stage")(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LEAD_STAGES.map((s) => <SelectItem key={s} value={s}>{t(`lstage.${s}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("lead.priority")}>
              <Select value={form.priority} onValueChange={(v) => set("priority")(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => <SelectItem key={p} value={p}>{t(`prio.${p}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("lead.assigned")}>
              <Select value={form.assigned_to} onValueChange={(v) => set("assigned_to")(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("lead.unassigned")}</SelectItem>
                  {profiles.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("lead.deal_value")}>
              <Input type="number" min="0" step="1" value={form.deal_value} onChange={(e) => set("deal_value")(e.target.value)} />
            </Field>
            <Field label={t("lead.tags")}>
              <Input placeholder="vip, tirana" value={form.tags} onChange={(e) => set("tags")(e.target.value)} />
            </Field>
            <Field label={t("lead.next_action")}>
              <Input value={form.next_action} onChange={(e) => set("next_action")(e.target.value)} />
            </Field>
            <Field label={t("lead.next_action_at")}>
              <Input type="datetime-local" value={form.next_action_at} onChange={(e) => set("next_action_at")(e.target.value)} />
            </Field>
            {form.stage === "lost" && (
              <Field label={t("lead.lost_reason")}>
                <Select value={form.lost_reason || "other"} onValueChange={(v) => set("lost_reason")(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {LOST_REASONS.map((r) => <SelectItem key={r} value={r}>{r.replace(/_/g, " ")}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            )}
          </div>
          <Field label={t("leads.notes")}>
            <Textarea rows={3} value={form.notes} onChange={(e) => set("notes")(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={save.isPending} className="brand-gradient text-white border-0">
              {t("common.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
