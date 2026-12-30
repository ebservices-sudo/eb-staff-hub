import { createServerFn } from "@tanstack/react-start";

/*
 * "Email me today's call list": sends the daily call reminder to the signed-in owner right now,
 * whatever the day or time, so it can be tested without waiting for 10:00.
 */
export type ReminderTestResult = { ok: true; sentTo: string } | { ok: false; reason: string };

export const sendCallReminderTest = createServerFn({ method: "POST" }).handler(
  async (): Promise<ReminderTestResult> => {
    const { createClient } = await import("@supabase/supabase-js");
    const { getRequest } = await import("@tanstack/react-start/server");
    const { runCallReminder } = await import("@/lib/call-reminder/reminder.server");

    const url = import.meta.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
    if (!process.env.RESEND_API_KEY || !serviceKey) return { ok: false, reason: "not_configured" };

    const auth = getRequest()?.headers.get("authorization") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!token) return { ok: false, reason: "signed_out" };

    const admin = createClient(url, serviceKey, {
      global: {
        fetch: (input, init) => {
          const headers = new Headers(init?.headers);
          if (
            serviceKey.startsWith("sb_secret_") &&
            headers.get("Authorization") === `Bearer ${serviceKey}`
          )
            headers.delete("Authorization");
          headers.set("apikey", serviceKey);
          return fetch(input, { ...init, headers });
        },
      },
      auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
    });
    const { data: userData, error } = await admin.auth.getUser(token);
    const user = userData?.user;
    if (error || !user?.email) return { ok: false, reason: "signed_out" };
    // The service key skips the database's PIN rule, so it has to be checked here.
    const { sessionPassedPin } = await import("@/lib/pin/pin.server");
    if (!(await sessionPassedPin(token))) return { ok: false, reason: "pin_required" };
    const { data: roles } = await admin.from("user_roles").select("role").eq("user_id", user.id);
    if (!(roles ?? []).some((r) => r.role === "admin")) return { ok: false, reason: "owners_only" };

    const result = await runCallReminder(undefined, { onlyEmail: user.email });
    if (result.sent.length) return { ok: true, sentTo: result.sent[0] };
    console.error("[call-reminder] test send failed", result);
    return { ok: false, reason: result.skipped ?? result.errors.join("; ") };
  },
);
