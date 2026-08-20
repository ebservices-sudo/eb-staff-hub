import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type LeadStage = Database["public"]["Enums"]["lead_stage"];
export type LeadPriority = Database["public"]["Enums"]["lead_priority"];
export type LeadSource = Database["public"]["Enums"]["lead_source"];
export type CallDirection = Database["public"]["Enums"]["call_direction"];
export type CallResult = Database["public"]["Enums"]["call_result"];
export type TaskKind = Database["public"]["Enums"]["task_kind"];
export type TaskStatus = Database["public"]["Enums"]["task_status"];
export type ActivityKind = Database["public"]["Enums"]["activity_kind"];

export type Lead = Database["public"]["Tables"]["leads"]["Row"];
export type Call = Database["public"]["Tables"]["calls"]["Row"];
export type Task = Database["public"]["Tables"]["tasks"]["Row"];
export type Activity = Database["public"]["Tables"]["activities"]["Row"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

export const LEAD_STAGES: LeadStage[] = [
  "new_lead",
  "contacted",
  "responded",
  "interested",
  "meeting",
  "proposal",
  "negotiation",
  "won",
  "lost",
];

export const OPEN_STAGES: LeadStage[] = LEAD_STAGES.filter((s) => s !== "won" && s !== "lost");

export const PRIORITIES: LeadPriority[] = ["low", "medium", "high", "urgent"];
export const SOURCES: LeadSource[] = ["instagram", "whatsapp", "referral", "website", "other"];
export const CALL_DIRECTIONS: CallDirection[] = ["outgoing", "incoming"];
export const CALL_RESULTS: CallResult[] = [
  "connected",
  "no_answer",
  "voicemail",
  "busy",
  "wrong_number",
  "callback",
  "not_interested",
];
export const TASK_KINDS: TaskKind[] = ["task", "meeting", "followup"];

export const LOST_REASONS = [
  "price",
  "no_budget",
  "competitor",
  "no_response",
  "not_interested",
  "bad_timing",
  "other",
];

export const stageColor: Record<LeadStage, string> = {
  new_lead: "bg-white/10 text-foreground border-white/15",
  contacted: "bg-primary/15 text-primary border-primary/30",
  responded: "bg-primary/20 text-primary border-primary/30",
  interested: "bg-accent/20 text-accent border-accent/30",
  meeting: "bg-violet-500/20 text-violet-300 border-violet-500/30",
  proposal: "bg-amber-500/20 text-amber-300 border-amber-500/30",
  negotiation: "bg-orange-500/20 text-orange-300 border-orange-500/30",
  won: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  lost: "bg-white/5 text-muted-foreground border-white/10",
};

export const priorityColor: Record<LeadPriority, string> = {
  low: "bg-white/5 text-muted-foreground border-white/10",
  medium: "bg-primary/15 text-primary border-primary/25",
  high: "bg-amber-500/20 text-amber-300 border-amber-500/30",
  urgent: "bg-rose-500/20 text-rose-300 border-rose-500/30",
};

export function fmtCurrency(n: number, lang = "sq") {
  return new Intl.NumberFormat(lang === "sq" ? "sq-AL" : "en-US", {
    style: "currency",
    currency: "EUR",
    maximumFractionDigits: 0,
  }).format(n || 0);
}

export function fmtDateTime(v?: string | null) {
  if (!v) return "—";
  return new Date(v).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
}

export function fmtDate(v?: string | null) {
  if (!v) return "—";
  return new Date(v).toLocaleDateString();
}

export function startOfDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function dueBucket(due?: string | null): "overdue" | "today" | "upcoming" | "none" {
  if (!due) return "none";
  const d = new Date(due);
  const today = startOfDay();
  const tomorrow = new Date(today);
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (d < today) return "overdue";
  if (d < tomorrow) return "today";
  return "upcoming";
}

/** Simple deterministic lead score 0-100 */
export function computeScore(lead: Partial<Lead>, callCount = 0): number {
  let s = 0;
  const stageWeight: Record<string, number> = {
    new_lead: 5,
    contacted: 15,
    responded: 25,
    interested: 40,
    meeting: 55,
    proposal: 70,
    negotiation: 85,
    won: 100,
    lost: 0,
  };
  s += stageWeight[lead.stage ?? "new_lead"] ?? 0;
  if (lead.stage === "won" || lead.stage === "lost") return s;
  if (lead.phone) s += 5;
  if (lead.email) s += 5;
  if (Number(lead.deal_value ?? 0) > 0) s += 5;
  if (lead.priority === "high") s += 5;
  if (lead.priority === "urgent") s += 10;
  s += Math.min(callCount * 2, 10);
  return Math.max(0, Math.min(100, s));
}

export async function currentUserId() {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

export async function logActivity(input: {
  leadId?: string | null;
  kind: ActivityKind;
  action: string;
  description: string;
  entityType?: string;
  entityId?: string | null;
  occurredAt?: string;
  meta?: Record<string, unknown>;
}) {
  const actor = await currentUserId();
  if (!actor) return;
  await supabase.from("activities").insert({
    actor_id: actor,
    lead_id: input.leadId ?? null,
    kind: input.kind,
    action: input.action,
    description: input.description,
    entity_type: input.entityType ?? "lead",
    entity_id: input.entityId ?? input.leadId ?? null,
    occurred_at: input.occurredAt ?? new Date().toISOString(),
    meta: (input.meta ?? {}) as never,
  });
}

export async function fetchProfiles(): Promise<Profile[]> {
  const { data } = await supabase.from("profiles").select("*").order("full_name");
  return data ?? [];
}

export function profileName(profiles: Profile[], id?: string | null) {
  if (!id) return "—";
  const p = profiles.find((x) => x.id === id);
  return p?.full_name || p?.email || "—";
}
