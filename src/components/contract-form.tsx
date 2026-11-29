import { useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BILLING_CYCLES, CONTRACT_STATUSES, docTotals, money, type ContractStatus } from "@/lib/documents";
import { logActivity } from "@/lib/crm";

/** Accepts "150", "150.5", "150,50" and "1 200". */
const num = (v: string | number) => Number(String(v).replace(/\s/g, "").replace(",", ".")) || 0;

export interface ContractFormValues {
  id?: string;
  lead_id: string;
  client: string;
  client_legal_name: string;
  contact_person: string;
  client_address: string;
  client_email: string;
  client_phone: string;
  client_tax_id: string;
  title: string;
  intro: string;
  terms: string;
  plan: string;
  status: ContractStatus;
  vat_enabled: boolean;
  vat_rate: string;
  billing_cycle: string;
  start_date: string;
  end_date: string;
  valid_until: string;
  signer_name: string;
}

export interface ContractItemForm {
  group_label: string;
  plan_label: string;
  description: string;
  includes: string;
  period: string;
  quantity: string;
  unit_price: string;
}

export const emptyContract: ContractFormValues = {
  lead_id: "",
  client: "",
  client_legal_name: "",
  contact_person: "",
  client_address: "",
  client_email: "",
  client_phone: "",
  client_tax_id: "",
  title: "",
  intro: "",
  terms: "",
  plan: "",
  status: "draft",
  vat_enabled: true,
  vat_rate: "18",
  billing_cycle: "monthly",
  start_date: "",
  end_date: "",
  valid_until: "",
  signer_name: "",
};

export const emptyItem: ContractItemForm = {
  group_label: "",
  plan_label: "",
  description: "",
  includes: "",
  period: "muaj",
  quantity: "1",
  unit_price: "",
};

export function ContractForm({
  initial,
  initialItems,
}: {
  initial?: ContractFormValues;
  initialItems?: ContractItemForm[];
}) {
  const { t, lang } = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [form, setForm] = useState<ContractFormValues>(initial ?? emptyContract);
  const [items, setItems] = useState<ContractItemForm[]>(
    initialItems && initialItems.length ? initialItems : [{ ...emptyItem }]
  );

  const { data: leads = [] } = useQuery({
    queryKey: ["leads-min"],
    queryFn: async () => {
      const { data, error } = await supabase.from("leads").select("id, name, clinic").order("name");
      if (error) throw error;
      return data;
    },
  });

  const totals = useMemo(
    () =>
      docTotals(
        items.map((i, idx) => ({
          description: i.description,
          quantity: num(i.quantity),
          unit_price: num(i.unit_price),
          position: idx,
        })),
        Number(form.vat_rate) || 0,
        form.vat_enabled
      ),
    [items, form.vat_rate, form.vat_enabled]
  );

  const set = <K extends keyof ContractFormValues>(k: K, v: ContractFormValues[K]) =>
    setForm((f) => ({ ...f, [k]: v }));
  const setItem = (idx: number, k: keyof ContractItemForm, v: string) =>
    setItems((arr) => arr.map((it, i) => (i === idx ? { ...it, [k]: v } : it)));

  const save = useMutation({
    mutationFn: async () => {
      const { data: user } = await supabase.auth.getUser();
      const payload = {
        lead_id: form.lead_id || null,
        client: form.client,
        client_legal_name: form.client_legal_name || null,
        contact_person: form.contact_person || null,
        client_address: form.client_address || null,
        client_email: form.client_email || null,
        client_phone: form.client_phone || null,
        client_tax_id: form.client_tax_id || null,
        title: form.title,
        intro: form.intro || null,
        terms: form.terms || null,
        plan: form.plan || null,
        status: form.status,
        vat_enabled: form.vat_enabled,
        vat_rate: Number(form.vat_rate) || 0,
        billing_cycle: form.billing_cycle,
        start_date: form.start_date || null,
        end_date: form.end_date || null,
        valid_until: form.valid_until || null,
        signer_name: form.signer_name || null,
      };

      let contractId = form.id;
      if (contractId) {
        const { error } = await supabase.from("contracts").update(payload).eq("id", contractId);
        if (error) throw error;
        await supabase.from("contract_items").delete().eq("contract_id", contractId);
      } else {
        const { data: created, error } = await supabase
          .from("contracts")
          .insert({ ...payload, created_by: user.user?.id })
          .select()
          .single();
        if (error || !created) throw error;
        contractId = created.id;
      }

      // Keep every line that has a name or a price (a missing description no longer drops it).
      const rows = items
        .filter((i) => i.description.trim() || i.plan_label.trim() || num(i.unit_price) !== 0)
        .map((i, idx) => ({
          contract_id: contractId!,
          group_label: i.group_label || null,
          plan_label: i.plan_label || null,
          description: i.description.trim() || i.plan_label.trim() || i.group_label.trim() || "Shërbim",
          includes: i.includes || null,
          period: i.period || null,
          quantity: num(i.quantity),
          unit_price: num(i.unit_price),
          position: idx,
        }));
      if (rows.length) {
        const { error } = await supabase.from("contract_items").insert(rows);
        if (error) throw error;
      }

      await logActivity({
        leadId: form.lead_id || null,
        kind: "note",
        action: form.id ? "contract_updated" : "contract_created",
        description: `${form.id ? "Updated" : "Created"} contract "${form.title}" — ${form.client}`,
        entityType: "contract",
        entityId: contractId!,
      });

      return contractId!;
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ["contracts"] });
      qc.invalidateQueries({ queryKey: ["contract", id] });
      qc.invalidateQueries({ queryKey: ["recent-activity"] });
      toast.success(t("toast.saved"));
      navigate({ to: "/contracts/$id", params: { id } });
    },
    onError: () => toast.error(t("toast.error")),
  });

  const fmt = (n: number) => money(n, lang);

  return (
    <div className="space-y-6">
      <div className="glass-card p-6 grid gap-4 md:grid-cols-2">
        <Field label={t("contract.client")}>
          <Input value={form.client} onChange={(e) => set("client", e.target.value)} required />
        </Field>
        <Field label={t("contract.legal_name")}>
          <Input value={form.client_legal_name} onChange={(e) => set("client_legal_name", e.target.value)} />
        </Field>
        <Field label={t("contract.contact_person")}>
          <Input value={form.contact_person} onChange={(e) => set("contact_person", e.target.value)} />
        </Field>
        <Field label={t("contract.tax_id")}>
          <Input value={form.client_tax_id} onChange={(e) => set("client_tax_id", e.target.value)} />
        </Field>
        <Field label={t("contract.email")}>
          <Input type="email" value={form.client_email} onChange={(e) => set("client_email", e.target.value)} />
        </Field>
        <Field label={t("contract.phone")}>
          <Input value={form.client_phone} onChange={(e) => set("client_phone", e.target.value)} />
        </Field>
        <Field label={t("contract.address")} className="md:col-span-2">
          <Input value={form.client_address} onChange={(e) => set("client_address", e.target.value)} />
        </Field>
        <Field label={t("contract.lead")}>
          <Select value={form.lead_id || "none"} onValueChange={(v) => set("lead_id", v === "none" ? "" : v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">{t("contract.no_lead")}</SelectItem>
              {leads.map((l) => (
                <SelectItem key={l.id} value={l.id}>{l.name}{l.clinic ? ` — ${l.clinic}` : ""}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t("contract.status")}>
          <Select value={form.status} onValueChange={(v) => set("status", v as ContractStatus)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {CONTRACT_STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{t(`cstatus.${s}`)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <div className="glass-card p-6 grid gap-4 md:grid-cols-2">
        <Field label={t("contract.heading")} className="md:col-span-2">
          <Input value={form.title} onChange={(e) => set("title", e.target.value)} required />
        </Field>
        <Field label={t("contract.intro")} className="md:col-span-2">
          <Textarea rows={3} value={form.intro} onChange={(e) => set("intro", e.target.value)} />
        </Field>
        <Field label={t("contract.plan")}>
          <Input value={form.plan} onChange={(e) => set("plan", e.target.value)} placeholder="Business+" />
        </Field>
        <Field label={t("contract.billing_cycle")}>
          <Select value={form.billing_cycle} onValueChange={(v) => set("billing_cycle", v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {BILLING_CYCLES.map((c) => (
                <SelectItem key={c} value={c}>{t(`billing.${c}`)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t("contract.start_date")}>
          <Input type="date" value={form.start_date} onChange={(e) => set("start_date", e.target.value)} />
        </Field>
        <Field label={t("contract.end_date")}>
          <Input type="date" value={form.end_date} onChange={(e) => set("end_date", e.target.value)} />
        </Field>
        <Field label={t("contract.valid_until")}>
          <Input type="date" value={form.valid_until} onChange={(e) => set("valid_until", e.target.value)} />
        </Field>
        <Field label={t("contract.signer")}>
          <Input value={form.signer_name} onChange={(e) => set("signer_name", e.target.value)} />
        </Field>
        <Field label={t("contract.terms")} className="md:col-span-2">
          <Textarea rows={6} value={form.terms} onChange={(e) => set("terms", e.target.value)} />
        </Field>
      </div>

      <div className="glass-card p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h2 className="font-semibold">{t("contract.items")}</h2>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={form.vat_enabled} onCheckedChange={(v) => set("vat_enabled", v)} />
              {t("contract.vat_enabled")}
            </label>
            <div className="w-32">
              <Input
                type="number"
                min="0"
                step="0.1"
                value={form.vat_rate}
                onChange={(e) => set("vat_rate", e.target.value)}
                aria-label={t("contract.vat_rate")}
                disabled={!form.vat_enabled}
              />
            </div>
          </div>
        </div>

        {items.map((item, idx) => (
          <div key={idx} className="rounded-lg border border-border p-4 grid gap-3 md:grid-cols-6">
            <Field label={t("contract.group")} className="md:col-span-3">
              <Input value={item.group_label} onChange={(e) => setItem(idx, "group_label", e.target.value)} />
            </Field>
            <Field label={t("contract.plan_label")} className="md:col-span-3">
              <Input value={item.plan_label} onChange={(e) => setItem(idx, "plan_label", e.target.value)} />
            </Field>
            <Field label={t("prop.description")} className="md:col-span-3">
              <Input value={item.description} onChange={(e) => setItem(idx, "description", e.target.value)} />
            </Field>
            <Field label={t("doc.includes")} className="md:col-span-3">
              <Input value={item.includes} onChange={(e) => setItem(idx, "includes", e.target.value)} />
            </Field>
            <Field label={t("prop.qty")}>
              <Input type="text" inputMode="decimal" value={item.quantity} onChange={(e) => setItem(idx, "quantity", e.target.value)} />
            </Field>
            <Field label={t("prop.unit_price")}>
              <Input type="text" inputMode="decimal" value={item.unit_price} onChange={(e) => setItem(idx, "unit_price", e.target.value)} />
            </Field>
            <Field label={t("contract.period")}>
              <Input value={item.period} onChange={(e) => setItem(idx, "period", e.target.value)} />
            </Field>
            <div className="md:col-span-2 flex items-end text-sm text-muted-foreground">
              {fmt(num(item.quantity) * num(item.unit_price))}
            </div>
            <div className="flex items-end justify-end">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setItems((arr) => (arr.length > 1 ? arr.filter((_, i) => i !== idx) : arr))}
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
          </div>
        ))}

        <Button type="button" variant="outline" onClick={() => setItems((a) => [...a, { ...emptyItem }])}>
          <Plus className="h-4 w-4 mr-1" /> {t("contract.add_item")}
        </Button>

        <div className="pt-4 border-t border-border space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">{t("doc.subtotal")}</span><span>{fmt(totals.subtotal)}</span></div>
          {form.vat_enabled && (
            <div className="flex justify-between"><span className="text-muted-foreground">{t("doc.vat")} ({form.vat_rate}%)</span><span>{fmt(totals.vat)}</span></div>
          )}
          <div className="flex justify-between text-lg font-semibold"><span>{t("doc.total")}</span><span className="brand-text">{fmt(totals.total)}</span></div>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => navigate({ to: "/contracts" })}>{t("common.cancel")}</Button>
        <Button
          className=""
          disabled={!form.client || !form.title || save.isPending}
          onClick={() => save.mutate()}
        >
          {t("contract.save")}
        </Button>
      </div>
    </div>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={className}>
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="mt-1.5">{children}</div>
    </div>
  );
}
