import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { KeyRound, Loader2, ShieldAlert, Trash2 } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Panel } from "@/components/page";
import { PinInput } from "@/components/pin-input";
import { useT } from "@/lib/i18n";
import { fmtDateTime, fmtTime } from "@/lib/format";
import { fetchProfiles } from "@/lib/crm";
import { pinChange } from "@/lib/pin.functions";
import { pinIsWeak } from "@/lib/pin/types";
import { cn } from "@/lib/utils";

/** The new security tables aren't in the generated types yet. */
const db = supabase as unknown as SupabaseClient;

export interface SecurityState {
  user_id: string;
  pin_set_at: string | null;
  failed_total: number;
  locked_until: string | null;
  admin_locked: boolean;
}
interface LoginEvent {
  id: number;
  created_at: string;
  ip: string | null;
  device: string | null;
  pin_asked: boolean;
  result: string;
}
interface KnownIp {
  id: string;
  ip: string;
  device: string | null;
  first_seen_at: string;
  last_seen_at: string;
}

function useSecurityData(userId: string | null) {
  const state = useQuery({
    queryKey: ["sec-state", userId],
    enabled: !!userId,
    queryFn: async () =>
      (await db.from("user_security").select("*").eq("user_id", userId!).maybeSingle())
        .data as SecurityState | null,
  });
  const logins = useQuery({
    queryKey: ["sec-logins", userId],
    enabled: !!userId,
    queryFn: async () =>
      ((
        await db
          .from("user_login_events")
          .select("id,created_at,ip,device,pin_asked,result")
          .eq("user_id", userId!)
          .order("created_at", { ascending: false })
          .limit(20)
      ).data ?? []) as LoginEvent[],
  });
  const ips = useQuery({
    queryKey: ["sec-ips", userId],
    enabled: !!userId,
    queryFn: async () =>
      ((
        await db
          .from("user_known_ips")
          .select("id,ip,device,first_seen_at,last_seen_at")
          .eq("user_id", userId!)
          .order("last_seen_at", { ascending: false })
      ).data ?? []) as KnownIp[],
  });
  return { state, logins, ips };
}

function invalidateSecurity(qc: ReturnType<typeof useQueryClient>) {
  for (const k of ["sec-state", "sec-logins", "sec-ips", "sec-team"])
    qc.invalidateQueries({ queryKey: [k] });
}

/** "Siguria" in Profili im: PIN, change PIN, recent sign-ins and known networks. */
export function SecuritySection({ userId }: { userId: string | null }) {
  const { t } = useT();
  const { state } = useSecurityData(userId);
  const pinSet = state.data?.pin_set_at;
  return (
    <div className="space-y-5">
      <Panel title={t("sec.pin_title")} bodyClassName="space-y-4 p-5 text-sm">
        <p className="text-muted-foreground">
          {pinSet ? t("sec.pin_set").replace("{time}", fmtDateTime(pinSet)) : t("sec.pin_none")}
        </p>
        {pinSet && <ChangePinForm />}
      </Panel>
      <SignInsAndNetworks userId={userId} />
    </div>
  );
}

/** Recent sign-ins and known networks for one user (own profile, or an owner looking at staff). */
export function SignInsAndNetworks({ userId, compact }: { userId: string | null; compact?: boolean }) {
  const { t } = useT();
  const qc = useQueryClient();
  const { logins, ips } = useSecurityData(userId);

  const remove = useMutation({
    mutationFn: async (id: string | "all") => {
      const q = db.from("user_known_ips").delete();
      const { error } = id === "all" ? await q.eq("user_id", userId!) : await q.eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      invalidateSecurity(qc);
      toast.success(t("sec.removed"));
    },
    onError: () => toast.error(t("toast.error")),
  });

  const Wrap = ({ title, actions, children }: { title: string; actions?: ReactNode; children: ReactNode }) =>
    compact ? (
      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h4 className="kicker">{title}</h4>
          {actions}
        </div>
        {children}
      </section>
    ) : (
      <Panel title={title} actions={actions} bodyClassName="p-0">
        {children}
      </Panel>
    );

  return (
    <div className="space-y-5">
      <Wrap
        title={t("sec.known_ips")}
        actions={
          (ips.data?.length ?? 0) > 1 ? (
            <Button
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive"
              disabled={remove.isPending}
              onClick={() => remove.mutate("all")}
            >
              <Trash2 /> {t("sec.remove_all")}
            </Button>
          ) : null
        }
      >
        {!ips.data?.length ? (
          <p className="p-5 text-sm text-muted-foreground">{t("sec.known_ips_none")}</p>
        ) : (
          <ul className="divide-y text-sm">
            <li className="px-5 py-2 text-xs text-muted-foreground">{t("sec.known_ips_sub")}</li>
            {ips.data.map((ip) => (
              <li key={ip.id} className="flex items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <div className="font-mono font-medium">{ip.ip}</div>
                  <div className="truncate text-xs text-muted-foreground">
                    {ip.device ?? "—"} · {t("sec.first_seen")} {fmtDateTime(ip.first_seen_at)} ·{" "}
                    {t("sec.last_seen")} {fmtDateTime(ip.last_seen_at)}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  className="shrink-0 text-destructive hover:text-destructive"
                  disabled={remove.isPending}
                  onClick={() => remove.mutate(ip.id)}
                >
                  {t("sec.remove")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Wrap>

      <Wrap title={t("sec.logins")}>
        {!logins.data?.length ? (
          <p className="p-5 text-sm text-muted-foreground">{t("sec.logins_none")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 text-left font-medium">{t("sec.col_date")}</th>
                  <th className="px-4 py-2.5 text-left font-medium">{t("sec.col_ip")}</th>
                  <th className="hidden px-4 py-2.5 text-left font-medium sm:table-cell">
                    {t("sec.col_device")}
                  </th>
                  <th className="px-4 py-2.5 text-left font-medium">{t("sec.col_pin")}</th>
                  <th className="px-4 py-2.5 text-left font-medium">{t("sec.col_result")}</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {logins.data.map((e) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 tabular-nums">{fmtDateTime(e.created_at)}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{e.ip ?? "—"}</td>
                    <td className="hidden px-4 py-2.5 text-muted-foreground sm:table-cell">{e.device ?? "—"}</td>
                    <td className="px-4 py-2.5 text-muted-foreground">
                      {e.pin_asked ? t("sec.pin_asked") : t("sec.pin_not_asked")}
                    </td>
                    <td
                      className={cn(
                        "px-4 py-2.5",
                        ["pin_failed", "locked", "admin_locked"].includes(e.result) &&
                          "font-medium text-destructive",
                      )}
                    >
                      {t(`sec.res_${e.result}`)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Wrap>
    </div>
  );
}

/** Password + current PIN + new PIN twice. Clears known networks afterwards (server side). */
function ChangePinForm() {
  const { t } = useT();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [next2, setNext2] = useState("");
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: async () => {
      setError(null);
      if (pinIsWeak(next)) throw new Error(t("pin.err_weak"));
      if (next !== next2) throw new Error(t("pin.err_mismatch"));
      const res = await pinChange({ data: { password, current, next } });
      if (res.changed) return;
      if (res.state === "locked" || res.state === "admin_locked" || res.state === "ip_limited")
        throw new Error(t(`pin.${res.state}_title`));
      if (res.error === "wrong_password") throw new Error(t("sec.err_password"));
      if (res.error === "wrong_pin") throw new Error(t("sec.err_current"));
      if (res.error === "weak_pin") throw new Error(t("pin.err_weak"));
      throw new Error(t("pin.error"));
    },
    onSuccess: () => {
      setPassword("");
      setCurrent("");
      setNext("");
      setNext2("");
      setOpen(false);
      invalidateSecurity(qc);
      toast.success(t("sec.pin_changed"));
    },
    onError: (e) => {
      setCurrent("");
      setError((e as Error).message);
      invalidateSecurity(qc);
    },
  });

  if (!open)
    return (
      <Button variant="outline" onClick={() => setOpen(true)}>
        <KeyRound /> {t("sec.change_pin")}
      </Button>
    );

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
      className="space-y-4 rounded-xl border p-4"
    >
      <div className="space-y-1.5">
        <Label htmlFor="pin-pw">{t("sec.password")}</Label>
        <Input
          id="pin-pw"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="max-w-xs"
        />
      </div>
      <div className="grid gap-4">
        {(
          [
            ["sec.current_pin", current, setCurrent],
            ["sec.new_pin", next, setNext],
            ["sec.confirm_pin", next2, setNext2],
          ] as const
        ).map(([label, v, set]) => (
          <div key={label} className="space-y-1.5">
            <p className="text-sm font-medium">{t(label)}</p>
            <div className="[&>div]:justify-start">
              <PinInput label={t(label)} value={v} onChange={set} autoFocus={false} />
            </div>
          </div>
        ))}
      </div>
      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button
          type="submit"
          disabled={save.isPending || !password || current.length !== 4 || next.length !== 4 || next2.length !== 4}
        >
          {save.isPending && <Loader2 className="animate-spin" />}
          {t("sec.change_pin")}
        </Button>
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>
          {t("sec.cancel")}
        </Button>
      </div>
    </form>
  );
}

/** Owners: every member's PIN status, with reset / unlock / clear networks and details. */
export function TeamSecurity() {
  const { t } = useT();
  const qc = useQueryClient();
  const [openUser, setOpenUser] = useState<string | null>(null);

  const { data } = useQuery({
    queryKey: ["sec-team"],
    queryFn: async () => {
      const [profiles, states] = await Promise.all([
        fetchProfiles(),
        db.from("user_security").select("user_id,pin_set_at,failed_total,locked_until,admin_locked"),
      ]);
      return { profiles, states: (states.data ?? []) as SecurityState[] };
    },
  });

  const act = useMutation({
    mutationFn: async ({ fn, user }: { fn: "admin_pin_reset" | "admin_unlock" | "admin_clear_known_ips"; user: string }) => {
      const { error } = await db.rpc(fn, { p_target: user });
      if (error) throw error;
    },
    onSuccess: () => {
      invalidateSecurity(qc);
      toast.success(t("sec.done"));
    },
    onError: () => toast.error(t("toast.error")),
  });

  return (
    <Panel title={t("sec.team_title")} bodyClassName="p-0">
      <p className="px-5 pt-4 text-sm text-muted-foreground">{t("sec.team_sub")}</p>
      <ul className="mt-3 divide-y">
        {(data?.profiles ?? []).map((p) => {
          const s = data?.states.find((x) => x.user_id === p.id);
          const lockedNow = s?.locked_until && new Date(s.locked_until) > new Date();
          const status = s?.admin_locked
            ? t("sec.st_admin_locked")
            : lockedNow
              ? t("sec.st_locked").replace("{time}", fmtTime(s!.locked_until))
              : !s?.pin_set_at
                ? t("sec.st_no_pin")
                : t("sec.st_ok");
          const bad = s?.admin_locked || lockedNow;
          return (
            <li key={p.id} className="px-5 py-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="font-medium">{p.full_name || p.email}</div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium",
                        bad
                          ? "border-destructive/30 bg-destructive/10 text-destructive"
                          : "border-border bg-muted text-foreground",
                      )}
                    >
                      {bad && <ShieldAlert className="h-3 w-3" />}
                      {status}
                    </span>
                    {!!s?.failed_total && (
                      <span>{t("sec.wrong_total").replace("{n}", String(s.failed_total))}</span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {bad && (
                    <Button
                      size="sm"
                      disabled={act.isPending}
                      onClick={() => act.mutate({ fn: "admin_unlock", user: p.id })}
                    >
                      {t("sec.unlock")}
                    </Button>
                  )}
                  <ConfirmAction
                    label={t("sec.reset_pin")}
                    title={`${t("sec.reset_pin")}: ${p.full_name || p.email}`}
                    description={t("sec.reset_pin_confirm")}
                    onConfirm={() => act.mutate({ fn: "admin_pin_reset", user: p.id })}
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={act.isPending}
                    onClick={() => act.mutate({ fn: "admin_clear_known_ips", user: p.id })}
                  >
                    {t("sec.clear_ips")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setOpenUser(openUser === p.id ? null : p.id)}
                  >
                    {t("sec.details")}
                  </Button>
                </div>
              </div>
              {openUser === p.id && (
                <div className="mt-4 rounded-xl border bg-muted/30 p-4">
                  <SignInsAndNetworks userId={p.id} compact />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function ConfirmAction({
  label,
  title,
  description,
  onConfirm,
}: {
  label: string;
  title: string;
  description: string;
  onConfirm: () => void;
}) {
  const { t } = useT();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="outline">
          {label}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t("sec.cancel")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{t("sec.confirm")}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
