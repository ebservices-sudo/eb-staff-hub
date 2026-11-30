import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Eye, EyeOff, Loader2, Lock, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { AuthLayout } from "@/components/auth-layout";
import { PinInput } from "@/components/pin-input";
import { Button } from "@/components/ui/button";
import { useT } from "@/lib/i18n";
import { fmtDateTime, fmtTime } from "@/lib/format";
import { pinCreate, pinVerify } from "@/lib/pin.functions";
import { checkPinGate, forgetVerifiedSession, markSessionVerified } from "@/lib/pin/gate";
import { pinIsWeak, type PinResult } from "@/lib/pin/types";

export const Route = createFileRoute("/pin")({
  ssr: false,
  head: () => ({
    meta: [{ title: "PIN-i sekret · EB Staff Hub" }, { name: "robots", content: "noindex" }],
  }),
  component: PinPage,
});

type Screen = "loading" | "create" | "confirm" | "enter" | "blocked";

/** Second step after email + password: create the secret PIN, or enter it on a new network. */
function PinPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const [screen, setScreen] = useState<Screen>("loading");
  const [result, setResult] = useState<PinResult | null>(null);
  const [value, setValue] = useState("");
  const [first, setFirst] = useState("");
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function backToLogin() {
    forgetVerifiedSession();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  async function apply(res: PinResult) {
    setResult(res);
    setValue("");
    switch (res.state) {
      case "ok":
        await markSessionVerified();
        navigate({ to: "/dashboard", replace: true });
        return;
      case "signed_out":
        return backToLogin();
      case "create_pin":
        setFirst("");
        setScreen("create");
        if (res.error === "weak_pin") setError(t("pin.err_weak"));
        return;
      case "enter_pin":
        setScreen("enter");
        return;
      case "wrong_pin":
        setScreen("enter");
        setError(
          res.attempts_left === 1
            ? t("pin.err_wrong_one")
            : t("pin.err_wrong").replace("{n}", String(res.attempts_left ?? 0)),
        );
        return;
      default:
        setScreen("blocked");
    }
  }

  async function load() {
    setScreen("loading");
    setError(null);
    try {
      await apply(await checkPinGate());
    } catch {
      setResult({ state: "error" });
      setScreen("blocked");
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function submit(pin: string) {
    setError(null);
    if (screen === "create") {
      if (pinIsWeak(pin)) {
        setValue("");
        setError(t("pin.err_weak"));
        return;
      }
      setFirst(pin);
      setValue("");
      setScreen("confirm");
      return;
    }
    if (screen === "confirm" && pin !== first) {
      setFirst("");
      setValue("");
      setScreen("create");
      setError(t("pin.err_mismatch"));
      return;
    }
    setBusy(true);
    try {
      const res =
        screen === "confirm"
          ? await pinCreate({ data: { pin } })
          : await pinVerify({ data: { pin } });
      await apply(res);
    } catch {
      setValue("");
      setError(t("pin.error"));
    } finally {
      setBusy(false);
    }
  }

  const titles: Record<"create" | "confirm" | "enter", [string, string]> = {
    create: [t("pin.create_title"), t("pin.create_sub")],
    confirm: [t("pin.confirm_title"), t("pin.confirm_sub")],
    enter: [t("pin.enter_title"), t("pin.enter_sub")],
  };

  return (
    <AuthLayout>
      {screen === "loading" && (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      )}

      {(screen === "create" || screen === "confirm" || screen === "enter") && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (value.length === 4 && !busy) submit(value);
          }}
        >
          <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-primary">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold">{titles[screen][0]}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{titles[screen][1]}</p>

          <div className="mt-7">
            <PinInput
              key={screen}
              label={t("pin.label")}
              value={value}
              onChange={(v) => {
                setValue(v);
                if (v) setError(null);
              }}
              onComplete={(v) => !busy && submit(v)}
              reveal={reveal}
              disabled={busy}
              invalid={!!error}
            />
          </div>
          <div className="mt-3 flex justify-center">
            <button
              type="button"
              onClick={() => setReveal((r) => !r)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              {reveal ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              {reveal ? t("pin.hide") : t("pin.show")}
            </button>
          </div>

          <p
            role="alert"
            aria-live="polite"
            className="mt-4 min-h-[1.25rem] text-center text-sm font-medium text-destructive"
          >
            {error}
          </p>

          <Button type="submit" disabled={busy || value.length !== 4} className="mt-3 h-11 w-full">
            {busy ? (
              <>
                <Loader2 className="animate-spin" />
                {t("pin.checking")}
              </>
            ) : screen === "create" ? (
              t("pin.continue")
            ) : screen === "confirm" ? (
              t("pin.save")
            ) : (
              t("pin.continue")
            )}
          </Button>

          {screen === "enter" && (
            <p className="mt-4 text-center text-xs text-muted-foreground">{t("pin.forgot")}</p>
          )}
        </form>
      )}

      {screen === "blocked" && result && <Blocked result={result} onRetry={load} />}

      {screen !== "loading" && (
        <button
          type="button"
          onClick={backToLogin}
          className="mt-6 block w-full text-center text-sm font-medium text-primary"
        >
          ← {t("pin.back_login")}
        </button>
      )}
    </AuthLayout>
  );
}

function Blocked({ result, onRetry }: { result: PinResult; onRetry: () => void }) {
  const { t } = useT();
  const until = result.locked_until ? new Date(result.locked_until) : null;
  const sameDay = until && until.toDateString() === new Date().toDateString();
  const time = until ? (sameDay ? fmtTime(until) : fmtDateTime(until)) : "";

  const [title, body] =
    result.state === "locked"
      ? [t("pin.locked_title"), t("pin.locked_body").replace("{time}", time)]
      : result.state === "admin_locked"
        ? [t("pin.admin_locked_title"), t("pin.admin_locked_body")]
        : result.state === "ip_limited"
          ? [t("pin.ip_limited_title"), t("pin.ip_limited_body")]
          : result.state === "not_configured"
            ? [t("pin.error"), t("pin.not_configured")]
            : [t("pin.error"), ""];

  return (
    <div>
      <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/10 text-destructive">
        <Lock className="h-6 w-6" />
      </div>
      <h1 className="text-2xl font-bold">{title}</h1>
      {body && <p className="mt-2 text-sm text-muted-foreground">{body}</p>}
      {result.state !== "admin_locked" && (
        <Button variant="outline" className="mt-6 h-11 w-full" onClick={onRetry}>
          {t("pin.retry")}
        </Button>
      )}
    </div>
  );
}
