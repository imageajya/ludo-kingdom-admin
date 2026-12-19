import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createMxPayOrder, getPendingOrder } from "./mxpay.server";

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

export const createCoinOrderFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => createOrderSchema.parse(d))
  .handler(async ({ data, context }) => {
    const base = data.origin?.replace(/\/$/, "");
    const order = await createMxPayOrder({
      userId: context.user.id,
      amount: data.amount,
      customerMobile: data.customerMobile || undefined,
      redirectUrl: base ? `${base}/deposit` : undefined,
      callbackUrl: base ? `${base}/api/mxpay/callback` : undefined,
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
    const record = getPendingOrder(data.orderId, context.user.id);
    if (!record) {
      return { status: "EXPIRED" as const, utr: undefined };
    }
    return {
      status: record.status,
      utr: record.utr,
    };
  });

