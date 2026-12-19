import { createServerFn } from "@tanstack/react-start";
import { getRequestIP, setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./admin.server";
import { saveSmsSettings, smsSettingsSummary } from "./blacksms-config.server";
import { requestBlackSmsOtp, verifyBlackSmsOtp } from "./blacksms.server";

const phone = z.string().trim().max(32).regex(/^(?:\+91)?[6-9]\d{9}$/);

async function assertActivePlayer(client: Parameters<typeof assertAdmin>[0], userId: string) {
  const { data, error } = await client.from("profiles").select("is_blocked").eq("id", userId).single();
  if (error || !data || data.is_blocked) throw new Error("This account cannot request SMS verification.");
}

export const getBlackSmsSettingsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return smsSettingsSummary();
  });

export const saveBlackSmsSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    senderId: z.string().trim().regex(/^[A-Za-z0-9_-]{1,64}$/),
    route: z.number().int().min(1).max(9),
    apiKey: z.string().trim().max(2048).regex(/^[^\r\n]*$/).optional(),
  }).parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return saveSmsSettings(process.env["BLACKSMS_CONFIG_ENCRYPTION_SECRET"] ?? "", {
      senderId: data.senderId, route: data.route, ...(data.apiKey ? { apiKey: data.apiKey } : {}),
    });
  });

export const sendBlackSmsOtpFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ phone }).parse(input))
  .handler(async ({ context, data }) => {
    await assertActivePlayer(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    // Never trust caller-controlled X-Forwarded-For. Missing platform address shares a conservative bucket.
    return requestBlackSmsOtp(context.userId, data.phone, getRequestIP({ xForwardedFor: false }) ?? "unknown-platform-address");
  });

export const verifyBlackSmsOtpFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ phone, challengeId: z.string().uuid(), code: z.string().regex(/^\d{6}$/) }).parse(input))
  .handler(async ({ context, data }) => {
    await assertActivePlayer(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return verifyBlackSmsOtp(context.userId, data.challengeId, data.phone, data.code);
  });