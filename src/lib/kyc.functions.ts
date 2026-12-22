import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./admin.server";
import {
  deleteUserKyc,
  getTelegramKycConfig,
  getUserKyc,
  readAllKyc,
  reviewUserKyc,
  saveTelegramKycConfig,
  saveUserKyc,
} from "./kyc.server";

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
        panNumber: z.string().trim().min(10, "Enter a valid PAN number").max(10),
        aadhaarNumber: z.string().trim().regex(/^\d{12}$/, "Enter a valid 12-digit Aadhaar number"),
        photosBase64: z.array(z.string()).min(4, "Upload PAN and Aadhaar front & back photos").max(4),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return saveUserKyc({
      userId: context.userId,
      fullName: data.fullName,
      panNumber: data.panNumber,
      aadhaarNumber: data.aadhaarNumber,
      photosBase64: data.photosBase64,
    });
  });

export const getTelegramKycSettingsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    const cfg = await getTelegramKycConfig();
    return {
      chatId: cfg.chatId ?? "",
      tokenConfigured: Boolean(cfg.botToken || process.env["TELEGRAM_BOT_TOKEN"]?.trim()),
    };
  });

export const saveTelegramKycSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        chatId: z.string().trim().min(1, "Telegram Chat ID is required"),
        botToken: z.string().trim().optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return saveTelegramKycConfig(data);
  });

export const getAllKycFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    const all = await readAllKyc();
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const entries = Object.entries(all);
    await Promise.all(
      entries.map(async ([uid, rec]) => {
        const { data } = await supabaseAdmin.auth.admin.getUserById(uid).catch(() => ({ data: null }));
        const raw = data?.user?.phone || data?.user?.email || "";
        const digits = raw.replace(/\D/g, "");
        if (digits.length >= 10) {
          rec.userMobile = digits.slice(-10);
        } else {
          const { data: prof } = await supabaseAdmin
            .from("profiles")
            .select("display_name")
            .eq("id", uid)
            .maybeSingle();
          if (prof?.display_name) rec.userMobile = prof.display_name;
        }
      }),
    );
    return all;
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

export const deleteKycFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().min(1) }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return deleteUserKyc(data.userId);
  });

