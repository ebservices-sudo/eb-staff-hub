import { useState } from "react";
import { toast } from "sonner";
import { Download, Loader2 } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Panel } from "@/components/page";

/** Every table the CRM uses. The export only reads; nothing is changed or deleted. */
const TABLES = [
  "profiles",
  "user_roles",
  "leads",
  "calls",
  "tasks",
  "activities",
  "proposals",
  "proposal_items",
  "contracts",
  "contract_items",
  "deals",
] as const;

const PAGE = 1000;

async function readAll(db: SupabaseClient, table: string) {
  const rows: unknown[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db
      .from(table)
      .select("*")
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

/**
 * "Eksporto të dhënat": downloads one JSON file with all CRM data, as a backup and to
 * move the data to a new database. Rows the signed-in user can't read (security rules)
 * are not included, so the count per table is shown to check against the CRM.
 */
export function ExportData() {
  const [busy, setBusy] = useState(false);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);

  async function run() {
    setBusy(true);
    try {
      const db = supabase as unknown as SupabaseClient;
      const { data: u } = await db.auth.getUser();
      const out: Record<string, unknown[]> = {};
      for (const t of TABLES) out[t] = await readAll(db, t);
      const file = {
        app: "eb-staff-hub",
        exported_at: new Date().toISOString(),
        exported_by: u.user?.email ?? null,
        source: import.meta.env.VITE_SUPABASE_URL,
        tables: out,
      };
      const blob = new Blob([JSON.stringify(file, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `eb-staff-hub-te-dhenat-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      setCounts(Object.fromEntries(TABLES.map((t) => [t, out[t].length])));
      toast.success("Skedari u shkarkua.");
    } catch (e) {
      toast.error(`Eksporti dështoi: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel title="Eksporto të dhënat" bodyClassName="space-y-3 p-5 text-sm">
      <p className="text-muted-foreground">
        Shkarkon një skedar me të gjitha të dhënat e CRM-it (lead-et, telefonatat, ndjekjet,
        propozimet, kontratat). Vetëm lexon: nuk ndryshon dhe nuk fshin asgjë. Ruajeni në vend të
        sigurt, sepse ka të dhëna të klientëve.
      </p>
      <Button onClick={run} disabled={busy}>
        {busy ? <Loader2 className="animate-spin" /> : <Download />}
        {busy ? "Duke eksportuar…" : "Eksporto të dhënat"}
      </Button>
      {counts && (
        <ul className="grid grid-cols-2 gap-x-6 gap-y-1 rounded-lg border p-3 text-xs sm:grid-cols-3">
          {Object.entries(counts).map(([t, n]) => (
            <li key={t} className="flex justify-between gap-2">
              <span className="text-muted-foreground">{t}</span>
              <span className="tabular-nums font-medium">{n}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
