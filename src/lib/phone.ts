/**
 * Phone helpers. Kosovo numbers are stored as +383XXXXXXXX (8 digits after 383).
 * Existing numbers are never rewritten in the database: these helpers convert them
 * on the fly for Call / WhatsApp links, and validate new input in forms.
 */

export const DEFAULT_COUNTRY_CODE = "383";

/** Old Kosovo codes (Monaco +377, Slovenia +386) that are no longer valid for Kosovo numbers. */
const LEGACY_CODES = ["377", "386"];

export type PhoneCheck =
  | { ok: true; e164: string }
  | { ok: false; reason: "empty" | "legacy_code" | "invalid" };

/** Normalizes local and international formats to E.164. */
export function checkPhone(raw?: string | null): PhoneCheck {
  const input = (raw ?? "").trim();
  if (!input) return { ok: false, reason: "empty" };

  let digits = input.replace(/[^\d+]/g, "");
  if (digits.startsWith("00")) digits = "+" + digits.slice(2);

  if (digits.startsWith("+")) {
    const rest = digits.slice(1).replace(/\D/g, "");
    if (LEGACY_CODES.some((c) => rest.startsWith(c))) return { ok: false, reason: "legacy_code" };
    if (rest.startsWith(DEFAULT_COUNTRY_CODE)) {
      const local = rest.slice(3).replace(/^0/, "");
      return local.length === 8
        ? { ok: true, e164: `+383${local}` }
        : { ok: false, reason: "invalid" };
    }
    // Other countries (Europe expansion): accept a plausible E.164 length.
    return rest.length >= 8 && rest.length <= 15
      ? { ok: true, e164: `+${rest}` }
      : { ok: false, reason: "invalid" };
  }

  const only = digits.replace(/\D/g, "");
  if (only.startsWith(DEFAULT_COUNTRY_CODE) && only.length === 11)
    return { ok: true, e164: `+${only}` };
  if (LEGACY_CODES.some((c) => only.startsWith(c)) && only.length >= 11)
    return { ok: false, reason: "legacy_code" };
  // Local format: 049 972 442 / 038 123 456 → drop the leading 0.
  const local = only.replace(/^0/, "");
  return local.length === 8 ? { ok: true, e164: `+383${local}` } : { ok: false, reason: "invalid" };
}

export function normalizePhone(raw?: string | null): string | null {
  const r = checkPhone(raw);
  return r.ok ? r.e164 : null;
}

/** "+383 49 972 442" for display; leaves unrecognised numbers as typed. */
export function displayPhone(raw?: string | null): string {
  if (!raw) return "";
  const e = normalizePhone(raw);
  if (!e) return raw;
  if (e.startsWith("+383")) {
    const n = e.slice(4);
    return `+383 ${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5)}`;
  }
  return e;
}

export function telHref(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const e = normalizePhone(raw);
  if (e) return `tel:${e}`;
  const digits = raw.replace(/[^\d+]/g, "");
  return digits.length >= 6 ? `tel:${digits}` : undefined;
}

/** WhatsApp only works with a full international number, so only valid numbers get a link. */
export function whatsappHref(raw?: string | null, text?: string): string | undefined {
  const e = normalizePhone(raw);
  if (!e) return undefined;
  const q = text ? `?text=${encodeURIComponent(text)}` : "";
  return `https://wa.me/${e.slice(1)}${q}`;
}

/** Key used to detect duplicates regardless of how the number was typed. */
export function phoneKey(raw?: string | null): string {
  return normalizePhone(raw) ?? (raw ?? "").replace(/\D/g, "");
}
