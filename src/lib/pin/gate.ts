import { supabase } from "@/integrations/supabase/client";
import { pinStatus } from "@/lib/pin.functions";
import type { PinResult } from "./types";

/**
 * Browser side of the PIN gate. The real enforcement is in the database (RLS); this only decides
 * which screen to show, and remembers which session was already verified so that moving between
 * pages doesn't ask the server every time.
 */
let verifiedSession: string | null = null;

export function sessionIdOf(token: string | undefined): string | null {
  try {
    const part = token?.split(".")[1];
    if (!part) return null;
    const json = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    return (JSON.parse(json) as { session_id?: string }).session_id ?? null;
  } catch {
    return null;
  }
}

async function currentSessionId() {
  const { data } = await supabase.auth.getSession();
  return sessionIdOf(data.session?.access_token);
}

export async function markSessionVerified() {
  verifiedSession = await currentSessionId();
}

export function forgetVerifiedSession() {
  verifiedSession = null;
}

/** Asks the server whether this session may enter (known IP → verified on the spot). */
export async function checkPinGate(): Promise<PinResult> {
  const sid = await currentSessionId();
  if (!sid) return { state: "signed_out" };
  if (verifiedSession === sid) return { state: "ok" };
  const res = await pinStatus();
  if (res.state === "ok") verifiedSession = sid;
  return res;
}
