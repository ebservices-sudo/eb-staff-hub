import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pencil, PhoneIncoming, PhoneOutgoing } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useT } from "@/lib/i18n";
import { useRole } from "@/lib/use-role";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CallDialog } from "@/components/call-dialog";
import { cn } from "@/lib/utils";
import { CALL_RESULTS, fetchProfiles, fmtDateTime, profileName, startOfDay, type Call } from "@/lib/crm";

export const Route = createFileRoute("/_authenticated/calls")({
  head: () => ({
    meta: [
      { title: "Calls — EB Services CRM" },
      { name: "description", content: "Every call made: outcome, notes, next action and follow-up date." },
    ],
  }),
  component: CallsPage,
});

type Period = "today" | "week" | "month" | "all";
type CallRow = Call & { leads: { id: string; name: string; phone: string | null } | null };

function periodStart(p: Period) {
  const d = startOfDay();
  if (p === "week") d.setDate(d.getDate() - 6);
  if (p === "month") d.setDate(d.getDate() - 29);
  return p === "all" ? null : d.toISOString();
}

function CallsPage() {
  const { t } = useT();
  const { uid, isOwner } = useRole();
  const [period, setPeriod] = useState<Period>("week");
  const [result, setResult] = useState("all");
  const [person, setPerson] = useState<string | null>(null);
  const [editing, setEditing] = useState<CallRow | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const activePerson = person ?? (isOwner ? "all" : uid ?? "all");

  const { data: calls = [], isLoading } = useQuery({
    queryKey: ["calls", "log", period],
    queryFn: async () => {
      let q = supabase.from("calls").select("*, leads(id,name,phone)").order("occurred_at", { ascending: false }).limit(500);
      const since = periodStart(period);
      if (since) q = q.gte("occurred_at", since);
      return ((await q).data ?? []) as CallRow[];
    },
  });
  const { data: profiles = [] } = useQuery({ queryKey: ["profiles"], queryFn: fetchProfiles });

  const rows = useMemo(
    () => calls.filter((c) => (result === "all" || c.result === result) && (activePerson === "all" || c.created_by === activePerson)),
    [calls, result, activePerson],
  );
  const connected = rows.filter((c) => c.result === "connected" || c.result === "callback").length;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h1 className="text-2xl font-semibold">{t("calls.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("calls.summary").replace("{n}", String(rows.length)).replace("{c}", String(connected))}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border bg-card p-0.5 text-sm">
          {(["today", "week", "month", "all"] as const).map((p) => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={cn("rounded px-3 py-1", period === p ? "bg-muted font-medium" : "text-muted-foreground")}
            >
              {t(`calls.period.${p}`)}
            </button>
          ))}
        </div>
        <Select value={result} onValueChange={setResult}>
          <SelectTrigger className="w-[180px] bg-card"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("calls.all_outcomes")}</SelectItem>
            {CALL_RESULTS.map((r) => <SelectItem key={r} value={r}>{t(`cres.${r}`)}</SelectItem>)}
          </SelectContent>
        </Select>
        {profiles.length > 1 && (
          <Select value={activePerson} onValueChange={setPerson}>
            <SelectTrigger className="w-[200px] bg-card"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t("fu.scope.all")}</SelectItem>
              {profiles.map((p) => <SelectItem key={p.id} value={p.id}>{p.full_name || p.email}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-medium">{t("call.when")}</th>
              <th className="px-4 py-2.5 font-medium">{t("calls.business")}</th>
              <th className="px-4 py-2.5 font-medium">{t("call.outcome")}</th>
              <th className="px-4 py-2.5 font-medium">{t("call.notes")}</th>
              <th className="px-4 py-2.5 font-medium">{t("call.next_action")}</th>
              <th className="px-4 py-2.5 font-medium">{t("calls.by")}</th>
              <th className="px-2 py-2.5" />
            </tr>
          </thead>
          <tbody className="divide-y">
            {isLoading ? (
              <tr><td colSpan={7} className="px-4 py-6 text-muted-foreground">{t("common.loading")}</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-6 text-muted-foreground">{t("calls.empty")}</td></tr>
            ) : (
              rows.map((c) => (
                <tr key={c.id} className="align-top hover:bg-muted/40">
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span className="inline-flex items-center gap-1.5">
                      {c.direction === "incoming"
                        ? <PhoneIncoming className="h-3.5 w-3.5 text-muted-foreground" />
                        : <PhoneOutgoing className="h-3.5 w-3.5 text-muted-foreground" />}
                      {fmtDateTime(c.occurred_at)}
                    </span>
                  </td>
                  <td className="px-4 py-2.5">
                    {c.leads ? (
                      <Link to="/leads/$id" params={{ id: c.leads.id }} className="font-medium hover:underline">{c.leads.name}</Link>
                    ) : "—"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5">
                    <span className={cn("rounded px-2 py-0.5 text-xs font-medium", resultColor[c.result])}>{t(`cres.${c.result}`)}</span>
                  </td>
                  <td className="max-w-[320px] px-4 py-2.5 text-muted-foreground">
                    <span className="line-clamp-2 whitespace-pre-wrap">{c.notes || "—"}</span>
                  </td>
                  <td className="px-4 py-2.5">
                    {c.next_action || c.next_follow_up_at ? (
                      <>
                        <div>{c.next_action || t("call.default_title")}</div>
                        {c.next_follow_up_at && <div className="text-xs text-muted-foreground">{fmtDateTime(c.next_follow_up_at)}</div>}
                      </>
                    ) : <span className="text-muted-foreground">—</span>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-muted-foreground">{profileName(profiles, c.created_by)}</td>
                  <td className="px-2 py-1.5">
                    <Button size="sm" variant="ghost" title={t("call.edit")} onClick={() => { setEditing(c); setEditOpen(true); }}>
                      <Pencil />
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {editing && (
        <CallDialog
          call={editing}
          leadId={editing.lead_id}
          leadName={editing.leads?.name ?? ""}
          open={editOpen}
          onOpenChange={setEditOpen}
        />
      )}
    </div>
  );
}

const resultColor: Record<string, string> = {
  connected: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400",
  callback: "bg-blue-500/10 text-blue-700 dark:text-blue-400",
  no_answer: "bg-muted text-muted-foreground",
  busy: "bg-muted text-muted-foreground",
  voicemail: "bg-muted text-muted-foreground",
  not_interested: "bg-red-500/10 text-red-700 dark:text-red-400",
  wrong_number: "bg-red-500/10 text-red-700 dark:text-red-400",
};
