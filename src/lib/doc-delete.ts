import { supabase } from "@/integrations/supabase/client";
import { logActivity } from "./crm";

/**
 * Deletes a proposal or contract (its lines go with it). The lead is not touched,
 * and the activity log keeps a note of who deleted what.
 */
export async function deleteDocument(input: {
  kind: "proposal" | "contract";
  id: string;
  client: string;
  leadId?: string | null;
}) {
  const table = input.kind === "proposal" ? "proposals" : "contracts";
  const { error } = await supabase.from(table).delete().eq("id", input.id);
  if (error) throw error;
  await logActivity({
    leadId: input.leadId ?? null,
    kind: input.kind === "proposal" ? "proposal" : "note",
    action: `${input.kind}_deleted`,
    description: `${input.kind === "proposal" ? "Propozimi" : "Kontrata"} për ${input.client} u fshi`,
    entityType: input.kind,
    entityId: input.id,
  });
}
