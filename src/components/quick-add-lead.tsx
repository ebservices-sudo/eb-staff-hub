import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { ChevronDown } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/lib/i18n";
import { currentUserId, logActivity } from "@/lib/crm";
import { checkPhone, displayPhone, phoneKey } from "@/lib/phone";

/** Fastest way to save a lead during a call: only name + phone are needed. */
export function QuickAddLead({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}) {
  const { t } = useT();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [more, setMore] = useState(false);
  const [contact, setContact] = useState("");
  const [industry, setIndustry] = useState("");
  const [notes, setNotes] = useState("");
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!open) {
      setName("");
      setPhone("");
      setContact("");
      setIndustry("");
      setNotes("");
      setMore(false);
      setTouched(false);
    }
  }, [open]);

  const { data: existing = [] } = useQuery({
    queryKey: ["leads", "lookup"],
    enabled: open,
    queryFn: async () => (await supabase.from("leads").select("id,name,phone")).data ?? [],
  });

  const phoneCheck = checkPhone(phone);
  const phoneError =
    touched && !phoneCheck.ok
      ? phoneCheck.reason === "empty"
        ? t("qa.phone_required")
        : phoneCheck.reason === "legacy_code"
          ? t("qa.phone_legacy")
          : t("qa.phone_invalid")
      : null;

  const duplicate = useMemo(() => {
    if (!phoneCheck.ok && name.trim().length < 3) return null;
    const key = phoneCheck.ok ? phoneCheck.e164 : null;
    const nm = name.trim().toLowerCase();
    return (
      existing.find(
        (l) =>
          (key && phoneKey(l.phone) === key) ||
          (nm.length > 2 && l.name.trim().toLowerCase() === nm),
      ) ?? null
    );
  }, [existing, phoneCheck, name]);

  const save = useMutation({
    mutationFn: async () => {
      if (!phoneCheck.ok) throw new Error("phone");
      const uid = await currentUserId();
      const { data, error } = await supabase
        .from("leads")
        .insert({
          name: name.trim(),
          phone: phoneCheck.e164,
          contact_person: contact.trim() || null,
          industry: industry.trim() || null,
          notes: notes.trim() || null,
          stage: "new_lead",
          status: "new",
          source: "other",
          created_by: uid,
          assigned_to: uid,
        })
        .select("id")
        .single();
      if (error) throw error;
      await logActivity({
        leadId: data.id,
        kind: "note",
        action: "created",
        description: t("biz.created"),
      });
      return data.id;
    },
    onSuccess: (id) => {
      qc.invalidateQueries({ queryKey: ["leads"] });
      onOpenChange(false);
      toast.success(t("qa.saved"), {
        action: {
          label: t("qa.open"),
          onClick: () => navigate({ to: "/leads/$id", params: { id } }),
        },
      });
    },
    onError: (e) => {
      if ((e as Error).message === "phone") return;
      toast.error(t("qa.save_error"));
    },
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!name.trim() || !phoneCheck.ok) return;
    save.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("qa.title")}</DialogTitle>
          <DialogDescription>{t("qa.subtitle")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="qa-name">{t("biz.name")} *</Label>
            <Input
              id="qa-name"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("biz.name_ph")}
            />
            {touched && !name.trim() && (
              <p className="text-xs text-destructive">{t("qa.name_required")}</p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="qa-phone">{t("biz.phone")} *</Label>
            <Input
              id="qa-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              onBlur={() => setTouched(true)}
              placeholder="049 123 456"
            />
            {phoneError ? (
              <p className="text-xs text-destructive">{phoneError}</p>
            ) : phoneCheck.ok ? (
              <p className="text-xs text-muted-foreground">
                {t("qa.saved_as")} {displayPhone(phoneCheck.e164)}
              </p>
            ) : null}
          </div>

          {duplicate && (
            <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-900 dark:text-amber-200">
              {t("qa.duplicate")} <strong>{duplicate.name}</strong>.{" "}
              <button
                type="button"
                className="font-medium underline"
                onClick={() => {
                  onOpenChange(false);
                  navigate({ to: "/leads/$id", params: { id: duplicate.id } });
                }}
              >
                {t("qa.open")}
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMore((v) => !v)}
            className="flex items-center gap-1 text-sm font-medium text-primary"
          >
            <ChevronDown className={`h-4 w-4 transition-transform ${more ? "rotate-180" : ""}`} />
            {t("qa.more")}
          </button>

          {more && (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="qa-contact">{t("biz.contact")}</Label>
                <Input
                  id="qa-contact"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qa-industry">{t("biz.industry")}</Label>
                <Input
                  id="qa-industry"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder={t("biz.industry_ph")}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="qa-notes">{t("biz.notes")}</Label>
                <Textarea
                  id="qa-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending ? t("qa.saving") : t("qa.save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
