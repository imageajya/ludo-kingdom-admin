import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { paymentDestinations } from "./payment-destinations";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertAdmin } from "./admin.server";
import { mxPaySettingsSummary, saveMxPaySettings } from "./mxpay-config.server";
import {
  createMxPayOrder,
  getOrderStatusForUser,
  listUserDepositOrders,
  cleanupFailedDepositOrders,
  listAllDepositOrders,
  manualApproveDepositOrder,
  manualRejectDepositOrder,
} from "./mxpay.server";

const createOrderSchema = z.object({
  amount: z.number().finite().positive().min(10, "Minimum purchase is ₹10").max(50000, "Maximum purchase is ₹50,000"),
  customerMobile: z
    .string()
    .trim()
    .regex(/^\d{10}$/, "Enter a valid 10-digit mobile number")
    .optional()
    .or(z.literal("")),
  origin: z.string().url().optional(),
});

const orderStatusSchema = z.object({
  orderId: z.string().min(1),
});

export const cleanupFailedOrdersFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return cleanupFailedDepositOrders();
  });

export const getMxPaySettingsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return mxPaySettingsSummary();
  });

export const saveMxPaySettingsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        apiKey: z.string().trim().min(1, "API key is required").max(2048).regex(/^[^\r\n]*$/),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return saveMxPaySettings(data.apiKey);
  });

export const createCoinOrderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => createOrderSchema.parse(d))
  .handler(async ({ data, context }) => {
    let customerMobile = data.customerMobile || undefined;
    if (!customerMobile) {
      const { data: account } = await supabaseAdmin.auth.admin.getUserById(context.userId);
      let digits = account.user?.phone?.replace(/\D/g, "") ?? "";
      if (digits.length < 10) {
        const { data: authData } = await supabaseAdmin.auth.admin.getUserById(context.userId);
        const raw = authData?.user?.phone || authData?.user?.email || "";
        digits = raw.replace(/\D/g, "");
      }
      if (digits.length >= 10) {
        customerMobile = digits.slice(-10);
      }
    }
    const order = await createMxPayOrder({
      userId: context.userId,
      amount: data.amount,
      customerMobile,
      ...paymentDestinations(),
    });
    return {
      orderId: order.order_id,
      amount: order.amount,
      paymentUrl: order.payment_url,
      expiresAt: order.expires_at,
      provider: order.provider,
    };
  });

export const getCoinOrderStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => orderStatusSchema.parse(d))
  .handler(async ({ data, context }) => {
    return getOrderStatusForUser(data.orderId, context.userId);
  });

export const getMyDepositOrdersFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    setResponseHeader("Cache-Control", "no-store");
    return listUserDepositOrders(context.userId);
  });

export const getAdminDepositOrdersFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return listAllDepositOrders();
  });

export const manualApproveDepositFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        orderId: z.string().min(1),
        utr: z.string().trim().regex(/^\d{12}$/, "Enter a valid 12-digit UTR number"),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return manualApproveDepositOrder({
      adminId: context.userId,
      orderId: data.orderId,
      utr: data.utr,
    });
  });

export const manualRejectDepositFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        orderId: z.string().min(1),
        reason: z.string().trim().min(2, "Enter a rejection reason").max(200),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return manualRejectDepositOrder({
      orderId: data.orderId,
      reason: data.reason,
    });
  });
