import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./admin.server";
import {
  createWithdrawalRequest,
  getWalletBreakdown,
  getWithdrawalSettings,
  listAllWithdrawals,
  listUserWithdrawals,
  openWithdrawalForReview,
  reviewWithdrawalRequest,
  saveWithdrawalSettings,
} from "./withdrawals.server";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

export const getWalletBreakdownFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "no-store");
    return getWalletBreakdown(context.userId);
  });

export const getWithdrawalSettingsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    setResponseHeader("Cache-Control", "no-store");
    return getWithdrawalSettings();
  });

export const saveWithdrawalSettingsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        feePercent: z.number().finite().min(0).max(50),
        minWithdraw: z.number().int().min(10).max(100000),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return saveWithdrawalSettings(data);
  });

export const getMyWithdrawalsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "no-store");
    return listUserWithdrawals(context.userId);
  });

const createWithdrawalSchema = z
  .object({
    amount: z.number().int().positive(),
    method: z.enum(["upi", "bank"]),
    upiId: z.string().trim().max(100).optional(),
    accountHolder: z.string().trim().max(100).optional(),
    accountNumber: z.string().trim().max(32).optional(),
    ifsc: z.string().trim().max(20).optional(),
    bankName: z.string().trim().max(100).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.method === "upi") {
      if (!val.upiId || !val.upiId.includes("@")) {
        ctx.addIssue({ code: "custom", message: "Enter a valid UPI ID (e.g. name@upi)." });
      }
    } else {
      if (!val.accountHolder || !val.accountNumber || !val.ifsc) {
        ctx.addIssue({
          code: "custom",
          message: "Account holder, account number, and IFSC code are required for bank transfer.",
        });
      }
    }
  });

export const createWithdrawalFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => createWithdrawalSchema.parse(d))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "no-store");
    return createWithdrawalRequest({
      userId: context.userId,
      ...data,
    });
  });

export const getTodayPaymentsSummaryFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");

    const todayPrefix = new Date().toISOString().slice(0, 10);
    const [allWithdrawals, depositRes] = await Promise.all([
      listAllWithdrawals(),
      supabaseAdmin.storage.from("mxpay-config").download("deposit-orders.json"),
    ]);

    let allDeposits: Array<{
      orderId: string;
      userId: string;
      amount: number;
      status: string;
      utr?: string;
      createdAt: string;
    }> = [];
    if (depositRes.data) {
      try {
        const parsed = JSON.parse(await depositRes.data.text());
        if (Array.isArray(parsed)) allDeposits = parsed;
      } catch {
        // ignore
      }
    }

    const todayDeposits = allDeposits.filter(
      (d) => d.status === "TXN_SUCCESS" && d.createdAt?.startsWith(todayPrefix),
    );
    const todayWithdrawals = allWithdrawals.filter(
      (w) => w.status === "APPROVED" && w.createdAt?.startsWith(todayPrefix),
    );

    const todayDepositTotal = todayDeposits.reduce((s, d) => s + Number(d.amount || 0), 0);
    const todayWithdrawTotal = todayWithdrawals.reduce((s, w) => s + Number(w.netAmount || 0), 0);

    return {
      todayDepositTotal,
      todayWithdrawTotal,
      todayDeposits,
      todayWithdrawals,
    };
  });

export const getAdminWithdrawalsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return listAllWithdrawals();
  });

export const openWithdrawalFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().min(1) }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return openWithdrawalForReview(data.id);
  });

export const reviewWithdrawalFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        id: z.string().min(1),
        decision: z.enum(["APPROVED", "REJECTED"]),
        adminNote: z.string().trim().max(200).optional(),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return reviewWithdrawalRequest({
      adminId: context.userId,
      id: data.id,
      decision: data.decision,
      adminNote: data.adminNote,
    });
  });

