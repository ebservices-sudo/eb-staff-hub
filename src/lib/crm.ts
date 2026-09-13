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
  new_lead: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  contacted: "bg-blue-500/10 text-blue-400 border-blue-500/30",
  responded: "bg-sky-500/10 text-sky-400 border-sky-500/30",
  interested: "bg-indigo-500/10 text-indigo-400 border-indigo-500/30",
  meeting: "bg-violet-500/10 text-violet-400 border-violet-500/30",
  proposal: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  negotiation: "bg-orange-500/10 text-orange-400 border-orange-500/30",
  won: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  lost: "bg-slate-500/10 text-slate-400 border-slate-500/30",
};

export const priorityColor: Record<LeadPriority, string> = {
  low: "bg-slate-500/10 text-slate-400 border-slate-500/30",
  medium: "bg-blue-500/10 text-blue-400 border-blue-500/30",
  high: "bg-amber-500/10 text-amber-400 border-amber-500/30",
  urgent: "bg-red-500/10 text-red-400 border-red-500/30",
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

/** Value for <input type="datetime-local"> in the user's local time. */
export function toLocalInput(v?: string | Date | null) {
  if (!v) return "";
  const d = new Date(v);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function fromLocalInput(v: string) {
  return v ? new Date(v).toISOString() : null;
}

export type FollowUpPreset = "today" | "tomorrow" | "in3" | "week";
export const FOLLOW_UP_PRESETS: FollowUpPreset[] = ["today", "tomorrow", "in3", "week"];

/** Local datetime-input value for a quick follow-up preset (10:00, or +2h for today). */
export function presetDate(preset: FollowUpPreset) {
  const d = new Date();
  if (preset === "today") {
    d.setHours(d.getHours() + 2, 0, 0, 0);
    return toLocalInput(d);
  }
  d.setDate(d.getDate() + (preset === "tomorrow" ? 1 : preset === "in3" ? 3 : 7));
  d.setHours(10, 0, 0, 0);
  return toLocalInput(d);
}

export function telHref(phone?: string | null) {
  return phone ? `tel:${phone.replace(/[^\d+]/g, "")}` : undefined;
}

export function whatsappHref(phone?: string | null) {
  const digits = phone?.replace(/\D/g, "") ?? "";
  return digits.length >= 8 ? `https://wa.me/${digits.replace(/^0+/, "")}` : undefined;
}

/** Keeps the lead's "next action" columns in sync with its earliest open follow-up. */
export async function syncLeadNextStep(leadId: string) {
  const { data } = await supabase
    .from("tasks")
    .select("title,due_at")
    .eq("lead_id", leadId)
    .eq("status", "open")
    .not("due_at", "is", null)
    .order("due_at")
    .limit(1);
  const next = data?.[0];
  await supabase
    .from("leads")
    .update({ next_action: next?.title ?? null, next_action_at: next?.due_at ?? null })
    .eq("id", leadId);
}

export async function createFollowUp(input: {
  leadId: string;
  title: string;
  dueAt: string;
  notes?: string | null;
  kind?: TaskKind;
}) {
  const uid = await currentUserId();
  const { error } = await supabase.from("tasks").insert({
    lead_id: input.leadId,
    title: input.title,
    description: input.notes || null,
    kind: input.kind ?? "followup",
    due_at: input.dueAt,
    assigned_to: uid,
    created_by: uid,
  });
  if (error) throw error;
  await syncLeadNextStep(input.leadId);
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
