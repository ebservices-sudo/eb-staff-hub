import { createFileRoute } from "@tanstack/react-router";
import { ExportData } from "@/components/export-data";
import { SecuritySection } from "@/components/security-panel";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Moon, Sun } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar } from "@/components/app-shell";
import { PageHeader, Panel } from "@/components/page";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/lib/theme";
import { useRole } from "@/lib/use-role";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/profile")({
  head: () => ({ meta: [{ title: "Profili · EB Staff Hub" }] }),
  component: ProfilePage,
});

function ProfilePage() {
  const { t, lang, setLang } = useT();
  const { theme, setTheme } = useTheme();
  const { uid, isOwner } = useRole();
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");

  const { data: profile } = useQuery({
    queryKey: ["my-profile", uid],
    enabled: !!uid,
    queryFn: async () =>
      (await supabase.from("profiles").select("full_name,email").eq("id", uid!).maybeSingle()).data,
  });
  useEffect(() => {
    if (profile)
      setName(profile.full_name && profile.full_name !== profile.email ? profile.full_name : "");
  }, [profile]);

  const saveName = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: name.trim() || null })
        .eq("id", uid!);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["my-profile"] });
      qc.invalidateQueries({ queryKey: ["profiles"] });
      toast.success(t("profile.saved"));
    },
    onError: () => toast.error(t("toast.error")),
  });

  const savePw = useMutation({
    mutationFn: async () => {
      if (pw.length < 8) throw new Error(t("auth.password_short"));
      if (pw !== pw2) throw new Error(t("auth.password_mismatch"));
      const { error } = await supabase.auth.updateUser({ password: pw });
      if (error) throw new Error(t("toast.error"));
    },
    onSuccess: () => {
      setPw("");
      setPw2("");
      toast.success(t("auth.password_saved"));
    },
    onError: (e) => toast.error((e as Error).message),
  });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("profile.title")} description={t("profile.sub")} />

      <div className="space-y-5">
        <Panel title={t("profile.details")} bodyClassName="p-5">
          <div className="mb-5 flex items-center gap-4">
            <Avatar name={name || profile?.email} className="h-14 w-14 text-base" />
            <div>
              <div className="font-medium">{name || profile?.email}</div>
              <div className="text-sm text-muted-foreground">
                {profile?.email} · {isOwner ? t("role.owner") : t("role.staff")}
              </div>
            </div>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveName.mutate();
            }}
            className="flex flex-col gap-3 sm:flex-row sm:items-end"
          >
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="name">{t("profile.name")}</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <Button type="submit" disabled={saveName.isPending}>
              {t("common.save")}
            </Button>
          </form>
        </Panel>

        <Panel title={t("profile.prefs")} bodyClassName="grid gap-5 p-5 sm:grid-cols-2">
          <div>
            <p className="kicker mb-2">{t("profile.language")}</p>
            <Segmented
              value={lang}
              onChange={(v) => setLang(v as "sq" | "en")}
              options={[
                { value: "sq", label: "Shqip" },
                { value: "en", label: "English" },
              ]}
            />
          </div>
          <div>
            <p className="kicker mb-2">{t("profile.theme")}</p>
            <Segmented
              value={theme}
              onChange={(v) => setTheme(v as "light" | "dark")}
              options={[
                { value: "light", label: t("theme.light"), icon: <Sun className="h-4 w-4" /> },
                { value: "dark", label: t("theme.dark"), icon: <Moon className="h-4 w-4" /> },
              ]}
            />
          </div>
        </Panel>

        <ExportData />

        <Panel title={t("profile.change_password")} bodyClassName="p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              savePw.mutate();
            }}
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
          >
            <div className="space-y-1.5">
              <Label htmlFor="pw">{t("auth.new_password")}</Label>
              <Input
                id="pw"
                type="password"
                autoComplete="new-password"
                value={pw}
                onChange={(e) => setPw(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pw2">{t("auth.confirm_password")}</Label>
              <Input
                id="pw2"
                type="password"
                autoComplete="new-password"
                value={pw2}
                onChange={(e) => setPw2(e.target.value)}
              />
            </div>
            <Button type="submit" variant="outline" disabled={savePw.isPending || !pw}>
              {t("profile.change_password")}
            </Button>
          </form>
        </Panel>

        <h2 className="pt-2 text-lg font-semibold">{t("sec.title")}</h2>
        <SecuritySection userId={uid} />
      </div>
    </div>
  );
}

function Segmented({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string; icon?: React.ReactNode }[];
}) {
  return (
    <div className="inline-flex rounded-lg border bg-muted p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn(
            "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm",
            value === o.value
              ? "bg-card font-medium shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}
