/**
 * Secret PIN, server side. Runs only inside the Cloudflare Worker (load it with a dynamic import
 * inside a server function handler). The PIN is checked in the database by functions that only
 * the service role may call; this file adds the real client IP and the verified user/session.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getRequest } from "@tanstack/react-start/server";
import { clientIp, deviceLabel } from "./request-info";
import type { PinResult } from "./types";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
const PUBLISHABLE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "";

function isNewKey(k: string) {
  return k.startsWith("sb_publishable_") || k.startsWith("sb_secret_");
}

/** New-style Supabase keys are not JWTs and must not be sent as Bearer tokens. */
function keyFetch(key: string): typeof fetch {
  return (input, init) => {
    const headers = new Headers(init?.headers);
    if (isNewKey(key) && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
    headers.set("apikey", key);
    return fetch(input, { ...init, headers });
  };
}

function client(key: string, token?: string): SupabaseClient {
  return createClient(SUPABASE_URL, key, {
    global: {
      fetch: keyFetch(key),
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    },
    auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
  });
}

interface Caller {
  token: string;
  userId: string;
  sessionId: string;
  ip: string | null;
  device: string;
}

/** The signed-in user and session from the Bearer token, verified with Supabase Auth. */
async function caller(): Promise<Caller | null> {
  const req = getRequest();
  const auth = req?.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token || token.split(".").length !== 3) return null;
  const { data, error } = await client(PUBLISHABLE_KEY).auth.getClaims(token);
  const claims = data?.claims as { sub?: string; session_id?: string } | undefined;
  if (error || !claims?.sub || !claims.session_id) return null;
  return {
    token,
    userId: claims.sub,
    sessionId: claims.session_id,
    ip: clientIp(req.headers),
    device: deviceLabel(req.headers.get("user-agent")),
  };
}

/**
 * True when the database has no PIN functions (the secret_pin migration isn't applied), so the
 * CRM keeps working as before. Then the database also has no PIN rules, so nothing is skipped.
 */
async function pinNotInstalled(token: string): Promise<boolean> {
  const { error } = await client(PUBLISHABLE_KEY, token).rpc("session_verified");
  return error?.code === "PGRST202";
}

/** True when this session passed the PIN step (or the database has no PIN rules at all). */
export async function sessionPassedPin(token: string): Promise<boolean> {
  const { data, error } = await client(PUBLISHABLE_KEY, token).rpc("session_verified");
  return data === true || error?.code === "PGRST202";
}

type Action = "status" | "create" | "verify" | "change";

export async function runPin(
  action: Action,
  input: { pin?: string; password?: string; current?: string; next?: string } = {},
): Promise<PinResult> {
  const who = await caller();
  if (!who) return { state: "signed_out" };

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    if (await pinNotInstalled(who.token)) return { state: "ok" };
    console.error("[pin] SUPABASE_SERVICE_ROLE_KEY is not set");
    return { state: "not_configured" };
  }

  const base = {
    p_user: who.userId,
    p_session: who.sessionId,
    p_ip: who.ip,
    p_device: who.device,
  };
  const call =
    action === "status"
      ? (["pin_status", base] as const)
      : action === "create"
        ? (["pin_create", { ...base, p_pin: input.pin ?? "" }] as const)
        : action === "verify"
          ? (["pin_verify", { ...base, p_pin: input.pin ?? "" }] as const)
          : ([
              "pin_change",
              {
                ...base,
                p_password: input.password ?? "",
                p_current: input.current ?? "",
                p_new: input.next ?? "",
              },
            ] as const);

  const { data, error } = await client(serviceKey).rpc(call[0], call[1]);
  if (error) {
    if (error.code === "PGRST202" && (await pinNotInstalled(who.token))) return { state: "ok" };
    console.error(`[pin] ${call[0]} failed`, error.code, error.message);
    return { state: "error" };
  }
  return data as PinResult;
}
