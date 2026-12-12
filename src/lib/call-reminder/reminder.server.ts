/**
 * Daily call reminder: a weekday 10:00 (Kosovo time) email with overdue follow-ups, today's
 * follow-ups, upcoming ones, and leads to call so each person makes at least 3 calls a day.
 *
 * Runs inside the Cloudflare Worker, from two places:
 *   - the cron trigger (wrangler.jsonc → src/server/plugins/call-reminder.ts), and
 *   - the "Email me today's call list" button on the Follow-ups page (a test send).
 *
 * Worker settings (Cloudflare → Workers → this worker → Settings → Variables and Secrets):
 *   RESEND_API_KEY            (secret, required)  https://resend.com → API Keys
 *   SUPABASE_SERVICE_ROLE_KEY (secret, already set for the secret PIN)
 *   REMINDER_EMAILS           optional, comma list of CRM login emails. Default: lajqi.sh.euron@gmail.com
 *   REMINDER_FROM             optional sender. Default: "EB Services CRM <onboarding@resend.dev>"
 *   REMINDER_OFF_DAYS         optional days off (Secret, so it survives deploys and can be changed without one):
 *                             MM-DD / MM-DD..MM-DD yearly, YYYY-MM-DD one-off. Default: 12-24..01-05
 *   REMINDER_DAILY_GOAL       optional calls per day. Default: 3
 *   APP_URL                   optional CRM address for links. Default: https://crm.ebservicesks.com
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { displayPhone, telHref } from "@/lib/phone";

export const TIME_ZONE = "Europe/Belgrade"; // Kosovo time (CET/CEST)
const SEND_HOUR = 10;

type Env = Record<string, unknown>;

function setting(env: Env | undefined, key: string): string {
  const v = env?.[key];
  if (typeof v === "string" && v) return v;
  return (typeof process !== "undefined" ? process.env?.[key] : undefined) ?? "";
}

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "";

function serviceClient(key: string): SupabaseClient {
  const isNewKey = key.startsWith("sb_secret_");
  return createClient(SUPABASE_URL || "https://fcoynkpuhxgvkoezpxxq.supabase.co", key, {
    global: {
      // New-style keys are not JWTs and must not be sent as Bearer tokens.
      fetch: (input, init) => {
        const headers = new Headers(init?.headers);
        if (isNewKey && headers.get("Authorization") === `Bearer ${key}`)
          headers.delete("Authorization");
        headers.set("apikey", key);
        return fetch(input, { ...init, headers });
      },
    },
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
}

/* ---------------- Kosovo date helpers ---------------- */

interface LocalParts {
  y: number;
  m: number;
  d: number;
  hour: number;
  weekday: number; // 0 = Sunday … 6 = Saturday
}

function localParts(at: Date): LocalParts {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hourCycle: "h23",
      weekday: "short",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return {
    y: Number(parts.year),
    m: Number(parts.month),
    d: Number(parts.day),
    hour: Number(parts.hour) % 24,
    weekday: days.indexOf(parts.weekday),
  };
}

/** The UTC instant of 00:00 Kosovo time on the given local date (handles summer/winter time). */
function localMidnight(y: number, m: number, d: number): Date {
  const guess = new Date(Date.UTC(y, m - 1, d, 0, 0));
  const p = localParts(guess);
  const shownAsUtc = Date.UTC(p.y, p.m - 1, p.d, p.hour);
  const offsetMs = shownAsUtc - guess.getTime();
  return new Date(guess.getTime() - offsetMs);
}

function addLocalDays(y: number, m: number, d: number, n: number): Date {
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return localMidnight(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

function mmdd(m: number, d: number) {
  return m * 100 + d;
}

/**
 * True when the local date is a day off. REMINDER_OFF_DAYS is a comma list of:
 *   MM-DD or MM-DD..MM-DD            every year (ranges may wrap over New Year), e.g. 12-24..01-05
 *   YYYY-MM-DD or YYYY-MM-DD..YYYY-MM-DD   one time only, e.g. 2027-03-08
 */
export function isOffDay(p: Pick<LocalParts, "y" | "m" | "d">, spec: string): boolean {
  const yearly = mmdd(p.m, p.d);
  const exact = p.y * 10000 + yearly;
  for (const raw of spec
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)) {
    const [a, b = a] = raw.split("..").map((s) => s.trim());
    const pa = a.split("-").map(Number);
    const pb = b.split("-").map(Number);
    if (pa.some((n) => !n) || pb.some((n) => !n) || pa.length !== pb.length) continue;
    if (pa.length === 3) {
      const from = pa[0] * 10000 + mmdd(pa[1], pa[2]);
      const to = pb[0] * 10000 + mmdd(pb[1], pb[2]);
      if (exact >= from && exact <= to) return true;
    } else if (pa.length === 2) {
      const from = mmdd(pa[0], pa[1]);
      const to = mmdd(pb[0], pb[1]);
      if (from <= to ? yearly >= from && yearly <= to : yearly >= from || yearly <= to) return true;
    }
  }
  return false;
}

export type SkipReason = "weekend" | "day_off" | "not_10am";

/** Whether the scheduled run at `at` should send. Cron fires at 08:00 and 09:00 UTC; one is 10:00 in Kosovo. */
export function scheduleCheck(at: Date, offDays: string): SkipReason | null {
  const p = localParts(at);
  if (p.weekday === 0 || p.weekday === 6) return "weekend";
  if (isOffDay(p, offDays)) return "day_off";
  if (p.hour !== SEND_HOUR) return "not_10am";
  return null;
}

/* ---------------- Data ---------------- */

interface LeadRef {
  id: string;
  name: string;
  phone: string | null;
  contact_person: string | null;
  stage: string;
}
interface TaskRow {
  id: string;
  title: string;
  kind: string;
  due_at: string | null;
  assigned_to: string | null;
  created_by: string | null;
  lead_id: string | null;
  leads: LeadRef | null;
  /** First name of the teammate it's assigned to, when it isn't the reader's own. */
  owner?: string | null;
}
interface LeadRow extends LeadRef {
  industry: string | null;
  assigned_to: string | null;
  created_by: string | null;
  last_contacted_at: string | null;
  created_at: string;
}
interface Person {
  id: string;
  email: string;
  full_name: string | null;
}

export interface ReminderData {
  person: Person;
  dateLabel: string;
  overdue: TaskRow[];
  today: TaskRow[];
  upcoming: TaskRow[];
  suggestions: LeadRow[];
  callsLastWorkday: number;
  lastWorkdayLabel: string;
  callsThisWeek: number;
  goal: number;
  appUrl: string;
}

async function loadData(
  db: SupabaseClient,
  person: Person,
  people: Person[],
  now: Date,
  goal: number,
  appUrl: string,
): Promise<ReminderData> {
  const p = localParts(now);
  const todayStart = localMidnight(p.y, p.m, p.d);
  const tomorrowStart = addLocalDays(p.y, p.m, p.d, 1);
  const weekEnd = addLocalDays(p.y, p.m, p.d, 8);
  const mondayOffset = (p.weekday + 6) % 7;
  const weekStart = addLocalDays(p.y, p.m, p.d, -mondayOffset);
  const back = p.weekday === 1 ? 3 : p.weekday === 0 ? 2 : 1; // Monday looks back to Friday
  const lastWorkStart = addLocalDays(p.y, p.m, p.d, -back);
  const lastWorkEnd = addLocalDays(p.y, p.m, p.d, -back + 1);

  const ownerId = (row: { assigned_to: string | null; created_by: string | null }) =>
    row.assigned_to ?? row.created_by;
  const firstName = (id: string | null) => {
    const who = people.find((x) => x.id === id);
    return (who?.full_name || who?.email || "").split(/[\s@]/)[0] || null;
  };

  const [tasksRes, leadsRes, callsRes] = await Promise.all([
    db
      .from("tasks")
      .select(
        "id,title,kind,due_at,assigned_to,created_by,lead_id,leads(id,name,phone,contact_person,stage)",
      )
      .eq("status", "open")
      .order("due_at", { ascending: true, nullsFirst: false }),
    db
      .from("leads")
      .select(
        "id,name,phone,contact_person,stage,industry,assigned_to,created_by,last_contacted_at,created_at",
      )
      .not("stage", "in", "(won,lost)")
      .order("last_contacted_at", { ascending: true, nullsFirst: true })
      .limit(500),
    db
      .from("calls")
      .select("occurred_at")
      .eq("created_by", person.id)
      .gte("occurred_at", (weekStart < lastWorkStart ? weekStart : lastWorkStart).toISOString())
      .lt("occurred_at", now.toISOString()),
  ]);
  if (tasksRes.error) throw new Error(`tasks: ${tasksRes.error.message}`);
  if (leadsRes.error) throw new Error(`leads: ${leadsRes.error.message}`);
  if (callsRes.error) throw new Error(`calls: ${callsRes.error.message}`);

  const allOpen = (tasksRes.data ?? []) as unknown as TaskRow[];
  // Everyone's follow-ups (as on the CRM's "Të gjithë" tab); teammates' ones carry their name.
  const myTasks = allOpen.map((t) => {
    const id = ownerId(t);
    return id && id !== person.id ? { ...t, owner: firstName(id) } : t;
  });
  const overdue: TaskRow[] = [];
  const today: TaskRow[] = [];
  const upcoming: TaskRow[] = [];
  for (const t of myTasks) {
    if (!t.due_at) continue;
    const due = new Date(t.due_at);
    if (due < todayStart) overdue.push(t);
    else if (due < tomorrowStart) today.push(t);
    else if (due < weekEnd) upcoming.push(t);
  }

  // Leads to call: mine or unassigned, not won/lost, with no open follow-up. Never-called first.
  const withOpenTask = new Set(allOpen.map((t) => t.lead_id).filter(Boolean));
  const leads = (leadsRes.data ?? []) as LeadRow[];
  const suggestions = leads
    .filter(
      (l) => (l.assigned_to === person.id || !l.assigned_to) && !withOpenTask.has(l.id) && l.phone,
    )
    .slice(0, 5);

  const calls = (callsRes.data ?? []).map((c) => new Date(c.occurred_at as string));
  const callsLastWorkday = calls.filter((c) => c >= lastWorkStart && c < lastWorkEnd).length;
  const callsThisWeek = calls.filter((c) => c >= weekStart).length;

  const fmt = (d: Date, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, ...opts }).format(d);

  return {
    person,
    dateLabel: fmt(now, { weekday: "long", day: "numeric", month: "long" }),
    overdue,
    today,
    upcoming,
    suggestions,
    callsLastWorkday,
    lastWorkdayLabel: back === 1 ? "Yesterday" : fmt(lastWorkStart, { weekday: "long" }),
    callsThisWeek,
    goal,
    appUrl,
  };
}

/* ---------------- Email design ---------------- */

const C = {
  // Soft blue-grey page and off-white cards, so the email doesn't glare against Gmail's white.
  bg: "#dde2ee",
  card: "#f3f5fa",
  border: "#cfd5e4",
  text: "#0d0d1c",
  muted: "#5d6279",
  primary: "#322ebd",
  primarySoft: "#dfe3f8",
  navy: "#14135a",
  red: "#c81e1e",
  redSoft: "#fbe3e3",
  orange: "#d4520b",
  orangeSoft: "#fbe8d8",
  green: "#15803d",
  greenSoft: "#dcf2e3",
};
const FONT = "'Bricolage Grotesque', 'Segoe UI', Helvetica, Arial, sans-serif";

function esc(s: string | null | undefined): string {
  return (s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

function dueText(due: string, now: Date): string {
  const p = localParts(now);
  const todayStart = localMidnight(p.y, p.m, p.d).getTime();
  const d = new Date(due);
  const dp = localParts(d);
  const dayStart = localMidnight(dp.y, dp.m, dp.d).getTime();
  const days = Math.round((dayStart - todayStart) / 86_400_000);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
  const showTime = time !== "00:00" && time !== "23:59";
  if (days < 0) return days === -1 ? "1 day overdue" : `${-days} days overdue`;
  if (days === 0) return showTime ? `Today ${time}` : "Today";
  const date = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
  return showTime ? `${date} · ${time}` : date;
}

function callButton(phone: string | null, color: string): string {
  const href = telHref(phone);
  if (!href) return `<span style="font-size:12px;color:${C.muted};">No phone</span>`;
  return `<a href="${href}" style="display:inline-block;padding:7px 12px;border-radius:8px;background:${color};color:#ffffff;font-size:13px;font-weight:600;text-decoration:none;white-space:nowrap;">&#128222; Call</a>`;
}

function taskRows(tasks: TaskRow[], now: Date, accent: string, appUrl: string): string {
  return tasks
    .slice(0, 12)
    .map((t) => {
      const lead = t.leads;
      const name = lead?.name ?? "No lead";
      const link = lead ? `${appUrl}/leads/${lead.id}` : `${appUrl}/followups`;
      const ownerTag = t.owner
        ? `<span style="display:inline-block;margin-left:6px;padding:1px 7px;border-radius:999px;background:${C.primarySoft};color:${C.primary};font-size:11px;font-weight:700;vertical-align:middle;">${esc(t.owner)}</span>`
        : "";
      const sub = [
        t.kind === "meeting" ? "Meeting" : null,
        t.title,
        lead?.contact_person,
        displayPhone(lead?.phone),
      ]
        .filter(Boolean)
        .map((s) => esc(s as string))
        .join(" · ");
      return `<tr>
  <td style="padding:12px 0;border-top:1px solid ${C.border};">
    <a href="${link}" style="color:${C.text};font-size:15px;font-weight:600;text-decoration:none;">${esc(name)}</a>${ownerTag}
    <div style="color:${C.muted};font-size:13px;margin-top:2px;">${sub}</div>
    <div style="color:${accent};font-size:12px;font-weight:600;margin-top:4px;">${esc(t.due_at ? dueText(t.due_at, now) : "")}</div>
  </td>
  <td align="right" style="padding:12px 0 12px 12px;border-top:1px solid ${C.border};vertical-align:middle;">${callButton(lead?.phone ?? null, accent)}</td>
</tr>`;
    })
    .join("");
}

function section(
  title: string,
  count: number,
  accent: string,
  soft: string,
  rows: string,
  more: number,
): string {
  return `<tr><td style="padding:0 0 16px;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.card};border:1px solid ${C.border};border-radius:14px;">
    <tr><td style="padding:16px 20px 4px;">
      <span style="display:inline-block;width:8px;height:8px;border-radius:4px;background:${accent};margin-right:8px;vertical-align:middle;"></span>
      <span style="font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${C.text};vertical-align:middle;">${title}</span>
      <span style="display:inline-block;margin-left:8px;padding:1px 8px;border-radius:999px;background:${soft};color:${accent};font-size:12px;font-weight:700;vertical-align:middle;">${count}</span>
    </td></tr>
    <tr><td style="padding:4px 20px 8px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table>
      ${more > 0 ? `<div style="color:${C.muted};font-size:13px;padding:4px 0 8px;">+ ${more} more in the CRM</div>` : ""}
    </td></tr>
  </table>
</td></tr>`;
}

function suggestionRows(leads: LeadRow[], appUrl: string): string {
  return leads
    .map((l) => {
      const last = l.last_contacted_at
        ? `Last contact ${new Intl.DateTimeFormat("en-GB", { timeZone: TIME_ZONE, day: "numeric", month: "short" }).format(new Date(l.last_contacted_at))}`
        : "Never called";
      const sub = [l.industry, l.contact_person, displayPhone(l.phone), last]
        .filter(Boolean)
        .map((s) => esc(s as string))
        .join(" · ");
      return `<tr>
  <td style="padding:12px 0;border-top:1px solid ${C.border};">
    <a href="${appUrl}/leads/${l.id}" style="color:${C.text};font-size:15px;font-weight:600;text-decoration:none;">${esc(l.name)}</a>
    <div style="color:${C.muted};font-size:13px;margin-top:2px;">${sub}</div>
  </td>
  <td align="right" style="padding:12px 0 12px 12px;border-top:1px solid ${C.border};vertical-align:middle;">${callButton(l.phone, C.primary)}</td>
</tr>`;
    })
    .join("");
}

function stat(label: string, value: string, note: string, color: string): string {
  return `<td width="50%" style="padding:16px 20px;vertical-align:top;">
  <div style="font-size:12px;color:${C.muted};font-weight:600;text-transform:uppercase;letter-spacing:.04em;">${label}</div>
  <div style="font-size:26px;font-weight:700;color:${C.text};margin-top:4px;">${value}</div>
  <div style="font-size:12px;color:${color};font-weight:600;margin-top:2px;">${note}</div>
</td>`;
}

export function renderEmail(
  data: ReminderData,
  now: Date,
): { subject: string; html: string; text: string } {
  const { overdue, today, upcoming, suggestions, goal, appUrl } = data;
  const first = (data.person.full_name || data.person.email).split(/[\s@]/)[0];
  const firstName = first.charAt(0).toUpperCase() + first.slice(1);
  const dueNow = overdue.length + today.length;
  const extra = Math.max(goal - dueNow, 0);
  const weekGoal = goal * 5;
  const weekPct = Math.min(100, Math.round((data.callsThisWeek / weekGoal) * 100));

  const subject = overdue.length
    ? `📞 ${overdue.length} overdue call${overdue.length > 1 ? "s" : ""}${today.length ? ` + ${today.length} today` : ""} — make your ${goal} calls`
    : today.length
      ? `📞 ${today.length} call${today.length > 1 ? "s" : ""} due today — make your ${goal} calls`
      : `📞 Time to make your ${goal} calls today`;

  const headline = overdue.length
    ? `You have <span style="color:#fca5a5;font-weight:700;">${overdue.length} overdue</span> follow-up${overdue.length > 1 ? "s" : ""}. Start there.`
    : today.length
      ? `${today.length} follow-up${today.length > 1 ? "s are" : " is"} due today.`
      : `Nothing due today — a good day to call new leads.`;

  const lastOk = data.callsLastWorkday >= goal;
  const sections = [
    overdue.length
      ? section(
          "Overdue",
          overdue.length,
          C.red,
          C.redSoft,
          taskRows(overdue, now, C.red, appUrl),
          overdue.length - 12,
        )
      : "",
    today.length
      ? section(
          "Due today",
          today.length,
          C.orange,
          C.orangeSoft,
          taskRows(today, now, C.orange, appUrl),
          today.length - 12,
        )
      : "",
    extra > 0 && suggestions.length
      ? section(
          dueNow ? `${extra} more to reach ${goal} — call one of these` : `Call ${goal} of these`,
          suggestions.length,
          C.primary,
          C.primarySoft,
          suggestionRows(suggestions, appUrl),
          0,
        )
      : "",
    upcoming.length
      ? section(
          "Coming up this week",
          upcoming.length,
          C.green,
          C.greenSoft,
          taskRows(upcoming, now, C.green, appUrl),
          upcoming.length - 12,
        )
      : "",
  ].join("");

  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light only"><title>${esc(subject)}</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@400;600;700&display=swap" rel="stylesheet"></head>
<body style="margin:0;padding:0;background:${C.bg};font-family:${FONT};color:${C.text};">
<div style="display:none;max-height:0;overflow:hidden;">${esc(headline.replace(/<[^>]+>/g, ""))} Goal: ${goal} calls today.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">
  <tr><td style="padding:0 0 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.navy};background-image:linear-gradient(135deg,${C.navy} 0%,${C.primary} 100%);border-radius:16px;">
      <tr><td style="padding:22px 24px 6px;">
        <img src="${appUrl}/icons/icon-192.png" width="32" height="32" alt="EB" style="border-radius:8px;vertical-align:middle;">
        <span style="color:#ffffff;font-size:15px;font-weight:700;margin-left:8px;vertical-align:middle;">EB Services CRM</span>
        <span style="color:#c7c9f5;font-size:13px;float:right;line-height:32px;">${esc(data.dateLabel)}</span>
      </td></tr>
      <tr><td style="padding:10px 24px 24px;">
        <div style="color:#c7c9f5;font-size:14px;">Good morning ${esc(firstName)} ☀️</div>
        <div style="color:#ffffff;font-size:24px;font-weight:700;line-height:1.25;margin-top:6px;">Time to make your calls.</div>
        <div style="color:#e3e4fb;font-size:15px;margin-top:8px;">${headline}</div>
      </td></tr>
    </table>
  </td></tr>

  <tr><td style="padding:0 0 16px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.card};border:1px solid ${C.border};border-radius:14px;">
      <tr>
        ${stat("Today's goal", `${goal} calls`, dueNow ? `${dueNow} already waiting for you` : "Pick from the list below", C.primary)}
        ${stat(
          `${esc(data.lastWorkdayLabel)}`,
          `${data.callsLastWorkday} / ${goal}`,
          lastOk ? "✓ Goal reached" : `${goal - data.callsLastWorkday} short of the goal`,
          lastOk ? C.green : C.red,
        )}
      </tr>
      <tr><td colspan="2" style="padding:0 20px 16px;">
        <div style="font-size:12px;color:${C.muted};font-weight:600;margin-bottom:6px;">This week: ${data.callsThisWeek} of ${weekGoal} calls</div>
        <div style="background:${C.primarySoft};border-radius:999px;height:8px;overflow:hidden;">
          <div style="background:${C.primary};width:${weekPct}%;height:8px;border-radius:999px;"></div>
        </div>
      </td></tr>
    </table>
  </td></tr>

  ${sections}

  <tr><td align="center" style="padding:8px 0 20px;">
    <a href="${appUrl}/followups" style="display:inline-block;padding:13px 26px;border-radius:10px;background:${C.primary};color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">Open Follow-ups</a>
  </td></tr>
  <tr><td align="center" style="color:${C.muted};font-size:12px;line-height:1.5;padding:0 0 12px;">
    Sent by EB Services CRM every weekday at 10:00 · No emails on weekends or holidays.<br>
    Log each call in the CRM so tomorrow's numbers are right.
  </td></tr>
</table>
</td></tr></table>
</body></html>`;

  const line = (t: TaskRow) =>
    `- ${t.leads?.name ?? "No lead"}${t.owner ? ` [${t.owner}]` : ""} — ${t.title} — ${displayPhone(t.leads?.phone)} (${t.due_at ? dueText(t.due_at, now) : ""})`;
  const text = [
    `Good morning ${firstName} — time to make your calls (goal: ${goal} today).`,
    `${data.lastWorkdayLabel}: ${data.callsLastWorkday}/${goal} calls. This week: ${data.callsThisWeek}/${weekGoal}.`,
    overdue.length ? `\nOVERDUE (${overdue.length})\n${overdue.map(line).join("\n")}` : "",
    today.length ? `\nDUE TODAY (${today.length})\n${today.map(line).join("\n")}` : "",
    extra > 0 && suggestions.length
      ? `\nLEADS TO CALL\n${suggestions.map((l) => `- ${l.name} — ${displayPhone(l.phone)}`).join("\n")}`
      : "",
    upcoming.length ? `\nCOMING UP\n${upcoming.map(line).join("\n")}` : "",
    `\nOpen the CRM: ${appUrl}/followups`,
  ]
    .filter(Boolean)
    .join("\n");

  return { subject, html, text };
}

/* ---------------- Sending ---------------- */

async function sendEmail(
  env: Env | undefined,
  to: string,
  mail: { subject: string; html: string; text: string },
) {
  const key = setting(env, "RESEND_API_KEY");
  if (!key) throw new Error("RESEND_API_KEY is not set");
  const from = setting(env, "REMINDER_FROM") || "EB Services CRM <onboarding@resend.dev>";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: [to],
      subject: mail.subject,
      html: mail.html,
      text: mail.text,
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`);
}

export interface RunResult {
  sent: string[];
  skipped?: SkipReason | "not_configured";
  errors: string[];
}

/**
 * Builds and sends the reminder.
 * - scheduled: checks weekday / day off / 10:00 first, then emails everyone in REMINDER_EMAILS.
 * - onlyEmail: a test send to one CRM user, on any day and at any time.
 */
export async function runCallReminder(
  env: Env | undefined,
  opts: { now?: Date; scheduled?: boolean; onlyEmail?: string } = {},
): Promise<RunResult> {
  const now = opts.now ?? new Date();
  const offDays = setting(env, "REMINDER_OFF_DAYS") || "12-24..01-05";
  if (opts.scheduled) {
    const skip = scheduleCheck(now, offDays);
    if (skip) return { sent: [], skipped: skip, errors: [] };
  }
  const serviceKey = setting(env, "SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey || !setting(env, "RESEND_API_KEY"))
    return { sent: [], skipped: "not_configured", errors: [] };

  const goal = Number(setting(env, "REMINDER_DAILY_GOAL")) || 3;
  const appUrl = (setting(env, "APP_URL") || "https://crm.ebservicesks.com").replace(/\/$/, "");
  const emails = opts.onlyEmail
    ? [opts.onlyEmail]
    : (setting(env, "REMINDER_EMAILS") || "lajqi.sh.euron@gmail.com")
        .split(",")
        .map((e) => e.trim())
        .filter(Boolean);

  const db = serviceClient(serviceKey);
  const { data: people, error } = await db.from("profiles").select("id,email,full_name");
  if (error) return { sent: [], errors: [`profiles: ${error.message}`] };

  const result: RunResult = { sent: [], errors: [] };
  for (const email of emails) {
    const person = (people ?? []).find((p) => p.email?.toLowerCase() === email.toLowerCase()) as
      | Person
      | undefined;
    if (!person) {
      result.errors.push(`${email}: no CRM user with this email`);
      continue;
    }
    try {
      const data = await loadData(db, person, (people ?? []) as Person[], now, goal, appUrl);
      await sendEmail(env, person.email, renderEmail(data, now));
      result.sent.push(person.email);
    } catch (e) {
      result.errors.push(`${email}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  return result;
}
