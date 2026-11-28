/**
 * One place for every date, time and money format in the app.
 * EU format everywhere: DD.MM.YYYY, 24-hour time, amounts as "300 €".
 */

type DateInput = string | number | Date | null | undefined;

const pad = (n: number) => String(n).padStart(2, "0");

function toDate(v: DateInput): Date | null {
  if (v === null || v === undefined || v === "") return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

const WEEKDAYS: Record<"sq" | "en", string[]> = {
  sq: ["E diel", "E hënë", "E martë", "E mërkurë", "E enjte", "E premte", "E shtunë"],
  en: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
};
const WEEKDAYS_SHORT: Record<"sq" | "en", string[]> = {
  sq: ["Die", "Hën", "Mar", "Mër", "Enj", "Pre", "Sht"],
  en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
};
const MONTHS: Record<"sq" | "en", string[]> = {
  sq: [
    "Janar",
    "Shkurt",
    "Mars",
    "Prill",
    "Maj",
    "Qershor",
    "Korrik",
    "Gusht",
    "Shtator",
    "Tetor",
    "Nëntor",
    "Dhjetor",
  ],
  en: [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ],
};

const L = (lang?: string) => (lang === "en" ? "en" : "sq");

/** 28.11.2026 */
export function fmtDate(v: DateInput) {
  const d = toDate(v);
  if (!d) return "—";
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

/** 14:30 */
export function fmtTime(v: DateInput) {
  const d = toDate(v);
  if (!d) return "—";
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 28.11.2026 14:30 */
export function fmtDateTime(v: DateInput) {
  const d = toDate(v);
  if (!d) return "—";
  return `${fmtDate(d)} ${fmtTime(d)}`;
}

/** "Hën 30.11" — compact day label for lists. */
export function fmtDayShort(v: DateInput, lang?: string) {
  const d = toDate(v);
  if (!d) return "—";
  return `${WEEKDAYS_SHORT[L(lang)][d.getDay()]} ${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
}

/** "E shtunë, 28.11.2026" — page headers. */
export function fmtLongDate(v: DateInput, lang?: string) {
  const d = toDate(v);
  if (!d) return "—";
  return `${WEEKDAYS[L(lang)][d.getDay()]}, ${fmtDate(d)}`;
}

export function weekdayShort(dayIndex: number, lang?: string) {
  return WEEKDAYS_SHORT[L(lang)][dayIndex];
}

/** "Nëntor 2026" */
export function fmtMonthYear(v: DateInput, lang?: string) {
  const d = toDate(v);
  if (!d) return "—";
  return `${MONTHS[L(lang)][d.getMonth()]} ${d.getFullYear()}`;
}

/** "300 €", "1.250 €", "49,50 €" — same style as the Çmimorja. */
export function fmtMoney(n: number | string | null | undefined, opts: { decimals?: boolean } = {}) {
  const value = Number(n ?? 0);
  const safe = Number.isFinite(value) ? value : 0;
  const hasCents = Math.round(safe * 100) % 100 !== 0;
  const decimals = opts.decimals ?? hasCents;
  const fixed = Math.abs(safe).toFixed(decimals ? 2 : 0);
  const [int, cents] = fixed.split(".");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${safe < 0 ? "−" : ""}${grouped}${cents ? `,${cents}` : ""} €`;
}

/** Relative day label used in follow-up lists: Sot / Nesër / Dje, else the date. */
export function relativeDay(v: DateInput, lang?: string) {
  const d = toDate(v);
  if (!d) return "—";
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const day = new Date(d);
  day.setHours(0, 0, 0, 0);
  const diff = Math.round((day.getTime() - start.getTime()) / 86_400_000);
  const sq = L(lang) === "sq";
  if (diff === 0) return sq ? "Sot" : "Today";
  if (diff === 1) return sq ? "Nesër" : "Tomorrow";
  if (diff === -1) return sq ? "Dje" : "Yesterday";
  return fmtDayShort(d, lang);
}
