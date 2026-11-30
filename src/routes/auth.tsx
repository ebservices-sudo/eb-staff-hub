import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { AuthLayout } from "@/components/auth-layout";
import { useT } from "@/lib/i18n";
import { markSessionAlive, setRemember } from "@/lib/session";

export const Route = createFileRoute("/auth")({
  ssr: false,
  head: () => ({
    meta: [{ title: "Hyr · EB Staff Hub" }, { name: "robots", content: "noindex" }],
  }),
  component: AuthPage,
});

/** Google sign-in is shown only when the provider is switched on in Supabase. */
async function googleEnabled(): Promise<boolean> {
  try {
    const url = import.meta.env.VITE_SUPABASE_URL;
    const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
    const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    if (!res.ok) return false;
    const json = (await res.json()) as { external?: Record<string, boolean> };
    return !!json.external?.google;
  } catch {
    return false;
  }
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.7z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"
      />
      <path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z" />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"
      />
    </svg>
  );
}

function AuthPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "forgot">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [remember, setRememberState] = useState(true);
  const [loading, setLoading] = useState(false);
  const [google, setGoogle] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/dashboard", replace: true });
    });
    googleEnabled().then(setGoogle);
  }, [navigate]);

  async function onSignIn(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (error) {
      toast.error(t("auth.error"));
      return;
    }
    setRemember(remember);
    markSessionAlive();
    // Full page load: nothing from a previous account can stay in memory.
    window.location.replace("/dashboard");
  }

  async function onGoogle() {
    setRemember(remember);
    markSessionAlive();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/dashboard` },
    });
    if (error) toast.error(t("auth.google_off"));
  }

  async function onForgot(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    setSent(true);
  }

  if (mode === "forgot") {
    return (
      <AuthLayout>
        <h1 className="text-2xl font-bold">{t("auth.reset_title")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{t("auth.reset_sub")}</p>
        {sent ? (
          <div className="mt-6 rounded-lg border bg-accent p-4 text-sm">{t("auth.reset_sent")}</div>
        ) : (
          <form onSubmit={onForgot} className="mt-6 space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">{t("auth.email")}</Label>
              <Input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                className="h-11"
              />
            </div>
            <Button type="submit" disabled={loading} className="h-11 w-full">
              {t("auth.reset_send")}
            </Button>
          </form>
        )}
        <button
          onClick={() => {
            setMode("signin");
            setSent(false);
          }}
          className="mt-5 text-sm font-medium text-primary"
        >
          ← {t("auth.back_login")}
        </button>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout>
      <h1 className="text-3xl font-bold">{t("auth.title")}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t("auth.subtitle")}</p>

      {google && (
        <>
          <Button
            type="button"
            variant="outline"
            onClick={onGoogle}
            className="mt-6 h-11 w-full gap-2 bg-card"
          >
            <GoogleIcon />
            {t("auth.google")}
          </Button>
          <div className="my-5 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" />
            {t("auth.or")}
            <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      <form onSubmit={onSignIn} className={google ? "space-y-4" : "mt-6 space-y-4"}>
        <div className="space-y-1.5">
          <Label htmlFor="email">{t("auth.email")}</Label>
          <Input
            id="email"
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            className="h-11"
          />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">{t("auth.password")}</Label>
            <button
              type="button"
              onClick={() => setMode("forgot")}
              className="text-xs font-medium text-primary hover:underline"
            >
              {t("auth.forgot")}
            </button>
          </div>
          <Input
            id="password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="h-11"
          />
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox checked={remember} onCheckedChange={(v) => setRememberState(v === true)} />
          {t("auth.remember")}
        </label>
        <Button type="submit" disabled={loading} className="h-11 w-full">
          {loading ? t("auth.signing_in") : t("auth.signin")}
        </Button>
      </form>
    </AuthLayout>
  );
}
