import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./admin.server";
import { getUserKyc, readAllKyc, reviewUserKyc, saveUserKyc } from "./kyc.server";

export const getMyKycFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "no-store");
    return getUserKyc(context.userId);
  });

export const submitKycFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        fullName: z.string().trim().min(3, "Enter your full legal name").max(100),
        idType: z.enum(["PAN", "AADHAAR"]),
        idNumber: z.string().trim().min(8, "Enter a valid ID number").max(20),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return saveUserKyc({
      userId: context.userId,
      fullName: data.fullName,
      idType: data.idType,
      idNumber: data.idNumber,
    });
  });

export const getAllKycFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return readAllKyc();
  });

export const reviewKycFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        userId: z.string().min(1),
        decision: z.enum(["APPROVED", "REJECTED"]),
        adminNote: z.string().trim().max(200).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return reviewUserKyc(data);
  });

