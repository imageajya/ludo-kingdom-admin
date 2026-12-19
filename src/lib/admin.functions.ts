import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { MAX_BET, MIN_BET } from "./bet-rules";
import {
  adjustCoins,
  assertAdmin,
  setAdminRole,
  setBlocked,
  settleBet,
  updateSettings,
  cleanupCancelledChallenges,
} from "./admin.server";

const userId = z.string().uuid();

export const cleanupCancelledChallengesFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    return cleanupCancelledChallenges(context.userId);
  });

export const adjustCoinsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        userId,
        amount: z
          .number()
          .int()
          .min(-MAX_BET)
          .max(MAX_BET)
          .refine((n) => n !== 0, "Enter an amount"),
        note: z.string().trim().max(200),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return adjustCoins(context.userId, data.userId, data.amount, data.note);
  });

export const setBlockedFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId, blocked: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return setBlocked(data.userId, data.blocked);
  });

export const setAdminRoleFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId, makeAdmin: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return setAdminRole(context.userId, data.userId, data.makeAdmin);
  });

export const settleBetFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z.object({ betId: z.string().uuid(), winnerId: userId.nullable() }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return settleBet(context.userId, data.betId, data.winnerId);
  });

export const updateSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        minBet: z.number().int().min(MIN_BET).max(MAX_BET),
        commissionPercent: z.number().int().min(0).max(50),
        signupBonus: z.number().int().min(0).max(MAX_BET),
        announcement: z.string().trim().max(200),
        adminWhatsapp: z
          .string()
          .trim()
          .regex(/^[6-9][0-9]{9}$/, "Enter a 10-digit Indian WhatsApp number"),
      })
      .parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context.supabase, context.userId);
    return updateSettings(data);
  });
