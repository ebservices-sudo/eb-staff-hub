import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2, ArrowLeft } from "lucide-react";
import { toast } from "sonner";
import type { Database } from "@/integrations/supabase/types";

type ProposalStatus = Database["public"]["Enums"]["proposal_status"];
const STATUSES: ProposalStatus[] = ["draft", "sent", "accepted", "rejected"];

export const Route = createFileRoute("/_authenticated/proposals/new")({
  head: () => ({ meta: [{ title: "New proposal — EB Services CRM" }] }),
  component: NewProposalPage,
});

interface Item {
  description: string;
  quantity: string;
  unit_price: string;
}

function NewProposalPage() {
  const { t, lang } = useT();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    client: "",
    title: "",
    intro: "",
    status: "draft" as ProposalStatus,
    valid_until: "",
  });
  const [items, setItems] = useState<Item[]>([{ description: "", quantity: "1", unit_price: "0" }]);

  const total = useMemo(
    () => items.reduce((a, i) => a + (Number(i.quantity) || 0) * (Number(i.unit_price) || 0), 0),
    [items]
  );
  const fmt = (n: number) =>
    new Intl.NumberFormat(lang === "sq" ? "sq-AL" : "en-US", { style: "currency", currency: "EUR" }).format(n);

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
          created_by: user.user?.id,
        })
        .select()
        .single();
      if (error || !prop) throw error;
      const rows = items
        .filter((i) => i.description.trim())
        .map((i, idx) => ({
          proposal_id: prop.id,
          description: i.description,
          quantity: Number(i.quantity) || 0,
          unit_price: Number(i.unit_price) || 0,
          position: idx,
        }));
      if (rows.length > 0) {
        const { error: itemsError } = await supabase.from("proposal_items").insert(rows);
        if (itemsError) throw itemsError;
      }
      if (user.user?.id) {
        await supabase.from("activities").insert({
          actor_id: user.user.id,
          entity_type: "proposal",
          entity_id: prop.id,
          action: "created",
          description: `New proposal: ${form.title}`,
        });
      }
      return prop;
    },
    onSuccess: (prop) => {
      toast.success(t("toast.saved"));
      navigate({ to: "/proposals/$id", params: { id: prop.id } });
    },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <button onClick={() => navigate({ to: "/proposals" })} className="text-sm text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
        <ArrowLeft className="h-4 w-4" /> {t("prop.back")}
      </button>
      <h1 className="text-3xl font-semibold tracking-tight">{t("prop.new")}</h1>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
        className="space-y-6"
      >
        <div className="glass-card p-6 space-y-4">
          <div className="grid md:grid-cols-2 gap-4">
            <Field label={t("prop.client")}>
              <Input required value={form.client} onChange={(e) => setForm({ ...form, client: e.target.value })} />
            </Field>
            <Field label={t("prop.heading")}>
              <Input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </Field>
            <Field label={t("prop.status")}>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v as ProposalStatus })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {STATUSES.map((s) => <SelectItem key={s} value={s}>{t(`pstatus.${s}`)}</SelectItem>)}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("prop.valid_until")}>
              <Input type="date" value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} />
            </Field>
          </div>
          <Field label={t("prop.intro")}>
            <Textarea rows={4} value={form.intro} onChange={(e) => setForm({ ...form, intro: e.target.value })} />
          </Field>
        </div>

        <div className="glass-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold">{t("prop.items")}</h2>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setItems([...items, { description: "", quantity: "1", unit_price: "0" }])}
            >
              <Plus className="h-4 w-4 mr-1" /> {t("prop.add_item")}
            </Button>
          </div>
          <div className="space-y-2">
            {items.map((item, idx) => {
              const lineTotal = (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
              return (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <Input
                    className="col-span-6"
                    placeholder={t("prop.description")}
                    value={item.description}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].description = e.target.value;
                      setItems(next);
                    }}
                  />
                  <Input
                    className="col-span-2"
                    type="number"
                    step="0.01"
                    placeholder={t("prop.qty")}
                    value={item.quantity}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].quantity = e.target.value;
                      setItems(next);
                    }}
                  />
                  <Input
                    className="col-span-2"
                    type="number"
                    step="0.01"
                    placeholder={t("prop.unit_price")}
                    value={item.unit_price}
                    onChange={(e) => {
                      const next = [...items];
                      next[idx].unit_price = e.target.value;
                      setItems(next);
                    }}
                  />
                  <div className="col-span-1 text-right text-sm text-muted-foreground">{fmt(lineTotal)}</div>
                  <button
                    type="button"
                    onClick={() => setItems(items.filter((_, i) => i !== idx))}
                    className="col-span-1 text-muted-foreground hover:text-destructive justify-self-end"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="mt-6 pt-4 border-t border-white/5 flex items-center justify-between">
            <span className="text-sm text-muted-foreground">{t("prop.total")}</span>
            <span className="text-2xl font-semibold brand-text">{fmt(total)}</span>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={() => navigate({ to: "/proposals" })}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" disabled={create.isPending} className="brand-gradient text-white border-0">
            {t("prop.save")}
          </Button>
        </div>
      </form>
    </div>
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
