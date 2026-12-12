/**
 * Cloudflare cron → daily call reminder email.
 * Crons (wrangler.jsonc) fire Mon–Fri at 08:00 and 09:00 UTC; exactly one of them is 10:00 in
 * Kosovo (winter: UTC+1, summer: UTC+2). The reminder module skips the other one, weekends and days off.
 */
import { definePlugin } from "nitro";
import { runCallReminder } from "../../lib/call-reminder/reminder.server";

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook("cloudflare:scheduled", async ({ controller, env }) => {
    const now = new Date(controller.scheduledTime);
    const result = await runCallReminder(env as Record<string, unknown>, { now, scheduled: true });
    if (result.errors.length) console.error("[call-reminder]", controller.cron, result);
    else console.log("[call-reminder]", controller.cron, result);
  });
});
