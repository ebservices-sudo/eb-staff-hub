import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AuthLayout } from "@/components/auth-layout";
import { useT } from "@/lib/i18n";
import { markSessionAlive } from "@/lib/session";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Fjalëkalim i ri · EB Staff Hub" }, { name: "robots", content: "noindex" }],
  }),
  component: ResetPassword,
});

/** Landing page for the password-reset email link. */
function ResetPassword() {
  const { t } = useT();
  const navigate = useNavigate();
  const [ready, setReady] = useState<boolean | null>(null);
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setReady(true);
    });
    // The client reads the token from the link; give it a moment, then decide.
    const id = setTimeout(async () => {
      const { data } = await supabase.auth.getSession();
      setReady((r) => r ?? !!data.session);
    }, 1200);
    return () => {
      sub.subscription.unsubscribe();
      clearTimeout(id);
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return toast.error(t("auth.password_short"));
    if (pw !== pw2) return toast.error(t("auth.password_mismatch"));
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setLoading(false);
    if (error) return toast.error(t("auth.link_invalid"));
    markSessionAlive();
    toast.success(t("auth.password_saved"));
    navigate({ to: "/dashboard", replace: true });
  }

  return (
    <AuthLayout>
      <h1 className="text-2xl font-bold">{t("auth.reset_title")}</h1>
      {ready === false ? (
        <>
          <p className="mt-4 rounded-lg border bg-accent p-4 text-sm">{t("auth.link_invalid")}</p>
          <Button
            variant="outline"
            className="mt-4 w-full"
            onClick={() => navigate({ to: "/auth" })}
          >
            {t("auth.back_login")}
          </Button>
        </>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="pw">{t("auth.new_password")}</Label>
            <Input
              id="pw"
              type="password"
              autoComplete="new-password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              className="h-11"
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
              className="h-11"
            />
          </div>
          <Button type="submit" disabled={loading || ready === null} className="h-11 w-full">
            {t("auth.set_password")}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
