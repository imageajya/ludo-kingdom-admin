import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { claimReferral, getReferralSummary } from "./referrals.server";

export const getReferralSummaryFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "no-store");
    return getReferralSummary(context.userId);
  });

export const claimReferralFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ referrerId: z.string().trim().min(4).max(64) }).parse(d))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return claimReferral(context.userId, data.referrerId);
  });

