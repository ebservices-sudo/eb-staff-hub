import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { DocData } from "@/lib/documents";

const schema = z.object({
  kind: z.enum(["proposal", "contract"]),
  token: z.string().uuid(),
});

export const getPublicDoc = createServerFn({ method: "GET" })
  .inputValidator((data: unknown) => schema.parse(data))
  .handler(async ({ data }): Promise<DocData | null> => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    if (data.kind === "contract") {
      const { data: row } = await supabaseAdmin
        .from("contracts")
        .select("*, contract_items(*)")
        .eq("public_token", data.token)
        .maybeSingle();
      if (!row) return null;
      return {
        kind: "contract",
        id: row.id,
        title: row.title,
        client: row.client,
        client_legal_name: row.client_legal_name,
        contact_person: row.contact_person,
        client_address: row.client_address,
        client_email: row.client_email,
        client_phone: row.client_phone,
        client_tax_id: row.client_tax_id,
        intro: row.intro,
        terms: row.terms,
        plan: row.plan,
        status: row.status,
        vat_rate: Number(row.vat_rate),
        vat_enabled: row.vat_enabled,
        billing_cycle: row.billing_cycle,
        start_date: row.start_date,
        end_date: row.end_date,
        valid_until: row.valid_until,
        signer_name: row.signer_name,
        created_at: row.created_at,
        items: (row.contract_items ?? []).map((i) => ({
          id: i.id,
          group_label: i.group_label,
          plan_label: i.plan_label,
          description: i.description,
          includes: i.includes,
          period: i.period,
          quantity: Number(i.quantity),
          unit_price: Number(i.unit_price),
          position: i.position,
        })),
      };
    }

    const { data: row } = await supabaseAdmin
      .from("proposals")
      .select("*, proposal_items(*)")
      .eq("public_token", data.token)
      .maybeSingle();
    if (!row) return null;
    return {
      kind: "proposal",
      id: row.id,
      title: row.title,
      client: row.client,
      intro: row.intro,
      status: row.status,
      vat_rate: Number(row.vat_rate),
      vat_enabled: row.vat_enabled,
      valid_until: row.valid_until,
      created_at: row.created_at,
      items: (row.proposal_items ?? []).map((i) => ({
        id: i.id,
        group_label: i.group_label,
        plan_label: i.plan_label,
        description: i.description,
        includes: i.includes,
        period: i.period,
        quantity: Number(i.quantity),
        unit_price: Number(i.unit_price),
        position: i.position,
      })),
    };
  });
