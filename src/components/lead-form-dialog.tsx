import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { FollowUpPicker } from "@/components/follow-up-picker";
import {
  LEAD_STAGES, PRIORITIES, SOURCES, LOST_REASONS, createFollowUp, currentUserId, fetchProfiles, fromLocalInput,
  logActivity, type Lead, type LeadPriority, type LeadSource, type LeadStage,
} from "@/lib/crm";

type FormState = {
  name: string; contact_person: string; phone: string; email: string; website: string;
  industry: string; address: string; stage: LeadStage; notes: string;
  source: LeadSource; priority: LeadPriority; assigned_to: string; deal_value: string; lost_reason: string;
  follow_up: string;
};

function toForm(lead?: Lead | null): FormState {
  return {
    name: lead?.name ?? "",
    contact_person: lead?.contact_person ?? "",
    phone: lead?.phone ?? "",
    email: lead?.email ?? "",
    website: lead?.website ?? "",
    industry: lead?.industry ?? "",
    address: lead?.address ?? "",
    stage: lead?.stage ?? "new_lead",
    notes: lead?.notes ?? "",
    source: lead?.source ?? "other",
    priority: lead?.priority ?? "medium",
    assigned_to: lead?.assigned_to ?? "none",
    deal_value: lead?.deal_value ? String(lead.deal_value) : "",
    lost_reason: lead?.lost_reason ?? "",
    follow_up: "",
  };
}

const phoneKey = (s?: string | null) => (s ?? "").replace(/\D/g, "").slice(-8);

export function LeadFormDialog({
  lead, open, onOpenChange, onCreated,
}: { lead?: Lead | null; open: boolean; onOpenChange: (v: boolean) => void; onCreated?: (id: string) => void }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [form, setForm] = useState<FormState>(toForm(lead));
  const [more, setMore] = useState(false);
  const [seed, setSeed] = useState<string | null>(null);
  const seedKey = open ? lead?.id ?? "new" : null;
  if (seed !== seedKey) {
    setSeed(seedKey);
    if (open) { setForm(toForm(lead)); setMore(false); }
  }

  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles, enabled: open });
  const { data: lookup = [] } = useQuery({
    queryKey: ["leads-lookup"],
    enabled: open,
    queryFn: async () =>
      (await supabase.from("leads").select("id,name,phone,industry,address")).data ?? [],
  });

  const industries = useMemo(
    () => Array.from(new Set(lookup.map((l) => l.industry?.trim()).filter(Boolean) as string[])).sort(),
    [lookup],
  );

  const duplicate = useMemo(() => {
    const name = form.name.trim().toLowerCase();
    const phone = phoneKey(form.phone);
    return lookup.find(
      (l) =>
        l.id !== lead?.id &&
        ((phone.length >= 6 && phoneKey(l.phone) === phone) || (name.length > 2 && l.name.trim().toLowerCase() === name)),
    );
  }, [lookup, form.name, form.phone, lead?.id]);

  const save = useMutation({
    mutationFn: async () => {
      const uid = await currentUserId();
      const payload = {
        name: form.name.trim(),
        contact_person: form.contact_person.trim() || null,
        phone: form.phone.trim() || null,
        email: form.email.trim() || null,
        website: form.website.trim() || null,
        industry: form.industry.trim() || null,
        address: form.address.trim() || null,
        stage: form.stage,
        status: (form.stage === "won" ? "qualified" : form.stage === "lost" ? "lost" : form.stage === "new_lead" ? "new" : "contacted") as Lead["status"],
        notes: form.notes.trim() || null,
        source: form.source,
        priority: form.priority,
        assigned_to: form.assigned_to === "none" ? null : form.assigned_to,
        deal_value: Number(form.deal_value) || 0,
        lost_reason: form.stage === "lost" ? form.lost_reason || null : null,
      };

      if (lead) {
        const { error } = await supabase.from("leads").update(payload).eq("id", lead.id);
        if (error) throw error;
        if (lead.stage !== payload.stage) {
          await logActivity({
            leadId: lead.id, kind: "status_change", action: "stage",
            description: `${t(`lstage.${lead.stage}`)} → ${t(`lstage.${payload.stage}`)}`,
            meta: { from: lead.stage, to: payload.stage },
          });
        }
        return lead.id;
      }

      const { data, error } = await supabase
        .from("leads")
        .insert({ ...payload, created_by: uid, assigned_to: payload.assigned_to ?? uid })
        .select("id")
        .single();
      if (error) throw error;
      await logActivity({ leadId: data.id, kind: "note", action: "created", description: t("biz.created") });
      const due = fromLocalInput(form.follow_up);
      if (due) await createFollowUp({ leadId: data.id, title: t("call.default_title"), dueAt: due });
      return data.id;
    },
    onSuccess: (id) => {
      qc.invalidateQueries();
      toast.success(t("toast.saved"));
      onOpenChange(false);
      if (!lead) onCreated?.(id);
    },
    onError: () => toast.error(t("toast.error")),
  });

  const set = <K extends keyof FormState>(k: K) => (v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{lead ? t("biz.edit") : t("biz.new")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">
          <Field label={t("biz.name")} required>
            <Input required autoFocus value={form.name} onChange={(e) => set("name")(e.target.value)} placeholder={t("biz.name_ph")} />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("biz.phone")}>
              <Input type="tel" value={form.phone} onChange={(e) => set("phone")(e.target.value)} placeholder="+383 44 000 000" />
            </Field>
            <Field label={t("biz.contact")}>
              <Input value={form.contact_person} onChange={(e) => set("contact_person")(e.target.value)} />
            </Field>
          </div>

          {duplicate && (
            <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {t("biz.duplicate")}{" "}
                <Link to="/leads/$id" params={{ id: duplicate.id }} className="font-medium underline" onClick={() => onOpenChange(false)}>
                  {duplicate.name}
                </Link>
              </span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label={t("biz.industry")}>
              <Input list="industry-options" value={form.industry} onChange={(e) => set("industry")(e.target.value)} placeholder={t("biz.industry_ph")} />
              <datalist id="industry-options">
                {industries.map((i) => <option key={i} value={i} />)}
              </datalist>
            </Field>
            <Field label={t("biz.location")}>
              <Input value={form.address} onChange={(e) => set("address")(e.target.value)} placeholder={t("biz.location_ph")} />
            </Field>
            <Field label={t("biz.email")}>
              <Input type="email" value={form.email} onChange={(e) => set("email")(e.target.value)} />
            </Field>
            <Field label={t("biz.website")}>
              <Input value={form.website} onChange={(e) => set("website")(e.target.value)} placeholder="example.com" />
            </Field>
            <Field label={t("biz.status")}>
              <Select value={form.stage} onValueChange={(v) => set("stage")(v as LeadStage)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {LEAD_STAGES.map((s) => <SelectItem key={s} value={s}>{t(`lstage.${s}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            {form.stage === "lost" && (
              <Field label={t("lead.lost_reason")}>
                <Select value={form.lost_reason || "other"} onValueChange={(v) => set("lost_reason")(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {LOST_REASONS.map((r) => <SelectItem key={r} value={r}>{t(`lost.${r}`)}</SelectItem>)}
                  </SelectContent>
                </Select>
              </Field>
            )}
          </div>

          <Field label={t("biz.notes")}>
            <Textarea rows={3} value={form.notes} onChange={(e) => set("notes")(e.target.value)} />
          </Field>

          {!lead && (
            <Field label={t("biz.first_followup")}>
              <FollowUpPicker value={form.follow_up} onChange={set("follow_up")} />
            </Field>
          )}

          <div className="border-t pt-3">
            <button type="button" onClick={() => setMore((v) => !v)} className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
              <ChevronDown className={`h-4 w-4 transition-transform ${more ? "rotate-180" : ""}`} />
              {t("biz.more")}
            </button>
            {more && (
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label={t("leads.source")}>
                  <Select value={form.source} onValueChange={(v) => set("source")(v as LeadSource)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {SOURCES.map((s) => <SelectItem key={s} value={s}>{t(`source.${s}`)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label={t("lead.priority")}>
                  <Select value={form.priority} onValueChange={(v) => set("priority")(v as LeadPriority)}>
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
                      {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </Field>
                <Field label={t("lead.deal_value")}>
                  <Input type="number" min="0" step="1" value={form.deal_value} onChange={(e) => set("deal_value")(e.target.value)} />
                </Field>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
            <Button type="submit" disabled={save.isPending || !form.name.trim()}>
              {lead ? t("common.save") : t("biz.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-sm font-medium">
        {label}
        {required && <span className="text-destructive"> *</span>}
      </Label>
      {children}
    </div>
  );
}
