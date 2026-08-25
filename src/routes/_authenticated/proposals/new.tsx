import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import { docTotals, money } from "@/lib/documents";

const STATUSES = ["draft", "sent", "viewed", "accepted", "rejected"] as const;
type ProposalStatus = (typeof STATUSES)[number];

export const Route = createFileRoute("/_authenticated/proposals/new")({
  head: () => ({
    meta: [
      { title: "New proposal — EB Services CRM" },
      { name: "description", content: "Build a branded EB Services proposal with service plans, VAT and totals." },
      { property: "og:title", content: "New proposal — EB Services CRM" },
      { property: "og:description", content: "Build a branded EB Services proposal with service plans and VAT." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: NewProposalPage,
});

interface Item {
  group_label: string;
  plan_label: string;
  description: string;
  includes: string;
  period: string;
  quantity: string;
  unit_price: string;
}

const emptyItem: Item = {
  group_label: "",
  plan_label: "",
  description: "",
  includes: "",
  period: "muaj",
  quantity: "1",
  unit_price: "0",
};

function NewProposalPage() {
  const { t, lang } = useT();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    client: "",
    title: "",
    intro: "",
    status: "draft" as ProposalStatus,
    valid_until: "",
    vat_enabled: false,
    vat_rate: "18",
  });
  const [items, setItems] = useState<Item[]>([{ ...emptyItem }]);

  const totals = useMemo(
    () =>
      docTotals(
        items.map((i, idx) => ({
          description: i.description,
          quantity: Number(i.quantity) || 0,
          unit_price: Number(i.unit_price) || 0,
          position: idx,
        })),
        Number(form.vat_rate) || 0,
        form.vat_enabled
      ),
    [items, form.vat_rate, form.vat_enabled]
  );
  const fmt = (n: number) => money(n, lang);
  const setItem = (idx: number, k: keyof Item, v: string) =>
    setItems((arr) => arr.map((it, i) => (i === idx ? { ...it, [k]: v } : it)));

  const create = useMutation({
    mutationFn: async () => {
      const { data: user } = await supabase.auth.getUser();
      const { data: prop, error } = await supabase
        .from("proposals")
        .insert({
          client: form.client,
          title: form.title,
          intro: form.intro || null,
          status: form.status,
          valid_until: form.valid_until || null,
          vat_enabled: form.vat_enabled,
          vat_rate: Number(form.vat_rate) || 0,
          created_by: user.user?.id,
        })
        .select()
        .single();
      if (error || !prop) throw error;

      const rows = items
        .filter((i) => i.description.trim())
        .map((i, idx) => ({
          proposal_id: prop.id,
          group_label: i.group_label || null,
          plan_label: i.plan_label || null,
          description: i.description,
          includes: i.includes || null,
          period: i.period || null,
          quantity: Number(i.quantity) || 0,
          unit_price: Number(i.unit_price) || 0,
          position: idx,
        }));
      if (rows.length) {
        const { error: itemsError } = await supabase.from("proposal_items").insert(rows);
        if (itemsError) throw itemsError;
      }
      return prop.id as string;
    },
    onSuccess: (id) => {
      toast.success(t("toast.saved"));
      navigate({ to: "/proposals/$id", params: { id } });
    },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <button
        onClick={() => navigate({ to: "/proposals" })}
        className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
      >
        <ArrowLeft className="h-4 w-4" /> {t("prop.back")}
      </button>
      <h1 className="text-3xl font-semibold tracking-tight">{t("prop.new")}</h1>

      <div className="glass-card p-6 grid gap-4 md:grid-cols-2">
        <Field label={t("prop.client")}>
          <Input value={form.client} onChange={(e) => setForm({ ...form, client: e.target.value })} />
        </Field>
        <Field label={t("prop.heading")}>
          <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label={t("prop.status")}>
          <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as ProposalStatus })}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>{t(`pstatus.${s}`)}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label={t("prop.valid_until")}>
          <Input type="date" value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} />
        </Field>
        <Field label={t("prop.intro")} className="md:col-span-2">
          <Textarea rows={4} value={form.intro} onChange={(e) => setForm({ ...form, intro: e.target.value })} />
        </Field>
      </div>

      <div className="glass-card p-6 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <h2 className="font-semibold">{t("prop.items")}</h2>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={form.vat_enabled} onCheckedChange={(v) => setForm({ ...form, vat_enabled: v })} />
              {t("contract.vat_enabled")}
            </label>
            <div className="w-32">
              <Input
                type="number"
                min="0"
                step="0.1"
                value={form.vat_rate}
                onChange={(e) => setForm({ ...form, vat_rate: e.target.value })}
                aria-label={t("contract.vat_rate")}
                disabled={!form.vat_enabled}
              />
            </div>
          </div>
        </div>

        {items.map((item, idx) => (
          <div key={idx} className="rounded-2xl border border-white/10 p-4 grid gap-3 md:grid-cols-6">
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
              <Input type="number" min="0" value={item.quantity} onChange={(e) => setItem(idx, "quantity", e.target.value)} />
            </Field>
            <Field label={t("prop.unit_price")}>
              <Input type="number" min="0" step="0.01" value={item.unit_price} onChange={(e) => setItem(idx, "unit_price", e.target.value)} />
            </Field>
            <Field label={t("contract.period")}>
              <Input value={item.period} onChange={(e) => setItem(idx, "period", e.target.value)} />
            </Field>
            <div className="md:col-span-2 flex items-end text-sm text-muted-foreground">
              {fmt((Number(item.quantity) || 0) * (Number(item.unit_price) || 0))}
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
          <Plus className="h-4 w-4 mr-1" /> {t("prop.add_item")}
        </Button>

        <div className="pt-4 border-t border-white/10 space-y-1 text-sm">
          <div className="flex justify-between"><span className="text-muted-foreground">{t("doc.subtotal")}</span><span>{fmt(totals.subtotal)}</span></div>
          {form.vat_enabled && (
            <div className="flex justify-between"><span className="text-muted-foreground">{t("doc.vat")} ({form.vat_rate}%)</span><span>{fmt(totals.vat)}</span></div>
          )}
          <div className="flex justify-between text-lg font-semibold"><span>{t("prop.total")}</span><span className="brand-text">{fmt(totals.total)}</span></div>
        </div>
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => navigate({ to: "/proposals" })}>{t("common.cancel")}</Button>
        <Button
          className="brand-gradient text-white border-0"
          disabled={!form.client || !form.title || create.isPending}
          onClick={() => create.mutate()}
        >
          {t("prop.save")}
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
