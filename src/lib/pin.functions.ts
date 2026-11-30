import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { PinResult } from "@/lib/pin/types";

/*
 * Secret PIN server functions. The browser calls these with its Supabase session token
 * (attached by the global auth middleware); everything else happens on the server.
 */

const pin = z.string().max(8);

export const pinStatus = createServerFn({ method: "POST" }).handler(async (): Promise<PinResult> => {
  const { runPin } = await import("@/lib/pin/pin.server");
  return runPin("status");
});

export const pinCreate = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ pin }).parse(d))
  .handler(async ({ data }): Promise<PinResult> => {
    const { runPin } = await import("@/lib/pin/pin.server");
    return runPin("create", { pin: data.pin });
  });

export const pinVerify = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ pin }).parse(d))
  .handler(async ({ data }): Promise<PinResult> => {
    const { runPin } = await import("@/lib/pin/pin.server");
    return runPin("verify", { pin: data.pin });
  });

export const pinChange = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ password: z.string().max(200), current: pin, next: pin }).parse(d),
  )
  .handler(async ({ data }): Promise<PinResult> => {
    const { runPin } = await import("@/lib/pin/pin.server");
    return runPin("change", data);
  });
