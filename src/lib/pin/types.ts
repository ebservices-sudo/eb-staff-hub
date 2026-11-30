/** What the server tells the PIN screen. Never contains anything about the PIN itself. */
export type PinState =
  | "ok" // session verified: enter the CRM
  | "create_pin" // no PIN yet: create one
  | "enter_pin" // new IP: enter the PIN
  | "wrong_pin" // last PIN was wrong (attempts_left says how many remain)
  | "locked" // 5 wrong in a row: wait until locked_until
  | "admin_locked" // 10 wrong in total: an owner must unlock
  | "ip_limited" // too many wrong PINs from this network in the last hour
  | "signed_out" // the session no longer exists
  | "not_configured" // server secret missing
  | "error";

export interface PinResult {
  state: PinState;
  attempts_left?: number;
  locked_until?: string | null;
  error?: "weak_pin" | "wrong_password" | "wrong_pin" | "mismatch";
  changed?: boolean;
}

/** Same rule as public.pin_is_weak in the database (the server always checks again). */
export function pinIsWeak(p: string): boolean {
  if (!/^\d{4}$/.test(p)) return true;
  if (/^(\d)\1{3}$/.test(p)) return true;
  const runs = "0123456789";
  return runs.includes(p) || runs.split("").reverse().join("").includes(p);
}
