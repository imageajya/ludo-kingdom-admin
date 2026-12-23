import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { failFrom } from "./bets.server";
import { resolveMxPayApiKey } from "./mxpay-config.server";
import { z } from "zod";

export type MxPayTxnStatus = "PENDING" | "TXN_SUCCESS" | "FAILED" | "EXPIRED" | "CANCELLED";

export interface MxPayOrderResponse {
  order_id: string;
  provider: string;
  merchant_account_id: string;
  account_label: string;
  amount: number;
  template: string;
  payment_url: string;
  link_token: string;
  expires_at: string;
}

export interface MxPayCallbackPayload {
  // Nested format
  status?: boolean | MxPayTxnStatus;
  data?: {
    order_id: string;
    provider?: string;
    amount: number;
    txn_status: MxPayTxnStatus;
    utr?: string;
    gateway_txn?: string;
    paid_at?: string;
    expires_at?: string;
    payment_url?: string;
    remark1?: string;
  };
  // Flat webhook format
  event?: string;
  order_id?: string;
  amount?: number;
  utr?: string;
  remark1?: string;
}

interface PendingOrderRecord {
  userId: string;
  amount: number;
  status: MxPayTxnStatus;
  utr?: string;
  createdAt: number;
}

// In-memory store for active 10-minute payment links so status polling and
// webhook callbacks can correlate order_id -> userId without a schema change.
const pendingOrders = new Map<string, PendingOrderRecord>();

const BUCKET = "mxpay-config";
const DEPOSIT_ORDERS_PATH = "deposit-orders.json";

export interface DepositOrderRecord {
  orderId: string;
  userId: string;
  amount: number;
  status: MxPayTxnStatus;
  paymentUrl?: string;
  requestedAmount?: number;
  expiresAt?: string;
  utr?: string;
  createdAt: string;
  updatedAt: string;
  adminNote?: string;
}

async function ensureBucket(): Promise<void> {
  const { data } = await supabaseAdmin.storage.getBucket(BUCKET);
  if (!data) {
    await supabaseAdmin.storage.createBucket(BUCKET, { public: false });
  }
}

async function readDepositOrders(): Promise<DepositOrderRecord[]> {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(DEPOSIT_ORDERS_PATH);
  if (error && (String(error.statusCode) === "404" || error.message === "Object not found"))
    return [];
  if (error || !data) throw new Error("Could not check existing payments. Please try again.");
  const parsed: unknown = JSON.parse(await data.text());
  if (!Array.isArray(parsed))
    throw new Error("Could not check existing payments. Please try again.");
  return parsed as DepositOrderRecord[];
}

// One bounded lookup per player and amount survives worker restarts and the
// limited history file. Never use an in-memory cache to decide link reuse.
function paymentLinkPath(userId: string, amount: number): string {
  return `pending-links/${encodeURIComponent(userId)}/${amount}.json`;
}

async function readPaymentLink(userId: string, amount: number): Promise<DepositOrderRecord | null> {
  return readSavedOrder(paymentLinkPath(userId, amount));
}

async function readSavedOrder(path: string): Promise<DepositOrderRecord | null> {
  const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(path);
  if (error && (String(error.statusCode) === "404" || error.message === "Object not found"))
    return null;
  if (error || !data) throw new Error("Could not check existing payments. Please try again.");
  return JSON.parse(await data.text()) as DepositOrderRecord;
}

function orderRecordPath(orderId: string): string {
  return `order-records/${encodeURIComponent(orderId)}.json`;
}

async function saveOrderRecord(order: DepositOrderRecord): Promise<void> {
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(
      orderRecordPath(order.orderId),
      new Blob([JSON.stringify(order)], { type: "application/json" }),
      { upsert: true, contentType: "application/json" },
    );
  if (error) throw new Error("Could not save the payment link. Please try again later.");
}

async function savePaymentLink(order: DepositOrderRecord): Promise<void> {
  await ensureBucket();
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(
      paymentLinkPath(order.userId, order.requestedAmount ?? order.amount),
      new Blob([JSON.stringify(order)], { type: "application/json" }),
      { upsert: true, contentType: "application/json" },
    );
  if (error) throw new Error("Could not save the payment link. Please try again later.");
  await saveOrderRecord(order);
}

async function writeDepositOrders(rows: DepositOrderRecord[]): Promise<void> {
  await ensureBucket();
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(DEPOSIT_ORDERS_PATH, new Blob([JSON.stringify(rows)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });
  if (error) throw new Error("Could not save payment history. Please try again.");
}

export async function listAdminDepositOrders(): Promise<DepositOrderRecord[]> {
  return readDepositOrders();
}

function isCleanupOrder(order: DepositOrderRecord): boolean {
  return ["FAILED", "EXPIRED", "CANCELLED"].includes(order.status);
}

// Process saved records in bounded pages, including orders outside the recent history.
export async function cleanupFailedDepositOrders(): Promise<{ removed: number }> {
  let removed = 0;
  let offset = 0;
  const initialHistory = await readDepositOrders();
  const historyIds = new Set(initialHistory.map((order) => order.orderId));
  const removedHistoryIds = new Set<string>();
  const storage = supabaseAdmin.storage.from(BUCKET);
  for (;;) {
    const { data, error } = await storage.list("order-records", {
      limit: 100, offset, sortBy: { column: "name", order: "asc" },
    });
    if (error) throw new Error("Could not check payment records. Please try again.");
    if (!data?.length) break;
    let deletedOnPage = 0;
    for (const file of data) {
      const path = `order-records/${file.name}`;
      const order = await readSavedOrder(path);
      if (!order || !isCleanupOrder(order)) continue;
      const linkPath = paymentLinkPath(order.userId, order.requestedAmount ?? order.amount);
      const link = await readSavedOrder(linkPath);
      const paths = [path];
      if (link?.orderId === order.orderId && isCleanupOrder(link)) paths.push(linkPath);
      const result = await storage.remove(paths);
      if (result.error) throw new Error("Could not remove payment records. Please try again.");
      pendingOrders.delete(order.orderId);
      removed++;
      if (historyIds.has(order.orderId)) removedHistoryIds.add(order.orderId);
      deletedOnPage++;
    }
    offset += data.length - deletedOnPage;
  }
  const history = await readDepositOrders();
  // Also clear legacy records that predate per-order storage.
  const legacy = history.filter(isCleanupOrder);
  for (const order of legacy) {
    const linkPath = paymentLinkPath(order.userId, order.requestedAmount ?? order.amount);
    const link = await readSavedOrder(linkPath);
    if (link?.orderId === order.orderId && isCleanupOrder(link)) {
      const result = await storage.remove([linkPath]);
      if (result.error) throw new Error("Could not remove payment records. Please try again.");
    }
    pendingOrders.delete(order.orderId);
    if (!removedHistoryIds.has(order.orderId)) removed++;
  }
  await writeDepositOrders(history.filter((order) => !isCleanupOrder(order)));
  return { removed };
}

export async function listUserDepositOrders(userId: string): Promise<DepositOrderRecord[]> {
  const all = await readDepositOrders();
  return all.filter((r) => r.userId === userId).slice(0, 25);
}

export async function listAllDepositOrders(): Promise<
  Array<DepositOrderRecord & { userMobile?: string }>
> {
  const orders = await readDepositOrders();
  const uniqueUserIds = [...new Set(orders.map((o) => o.userId))];
  const mobileMap = new Map<string, string>();
  await Promise.all(
    uniqueUserIds.map(async (uid) => {
      const { data } = await supabaseAdmin.auth.admin.getUserById(uid).catch(() => ({ data: null }));
      const raw = data?.user?.phone || data?.user?.email || "";
      const digits = raw.replace(/\D/g, "");
      if (digits.length >= 10) {
        mobileMap.set(uid, digits.slice(-10));
      } else {
        const { data: prof } = await supabaseAdmin
          .from("profiles")
          .select("display_name")
          .eq("id", uid)
          .maybeSingle();
        if (prof?.display_name) {
          mobileMap.set(uid, prof.display_name);
        }
      }
    }),
  );
  return orders.map((o) => ({
    ...o,
    ...(mobileMap.has(o.userId) ? { userMobile: mobileMap.get(o.userId)! } : {}),
  }));
}

export async function manualApproveDepositOrder(input: {
  adminId: string;
  orderId: string;
  utr: string;
}): Promise<DepositOrderRecord> {
  const cleanUtr = input.utr.trim();
  if (!cleanUtr) throw new Error("UTR is required to approve a deposit.");

  const orders = await readDepositOrders();
  const target = orders.find((o) => o.orderId === input.orderId);
  if (!target) throw new Error("Deposit order not found.");
  if (target.status === "TXN_SUCCESS") {
    throw new Error("This deposit order is already approved.");
  }

  const { data: existingByOrder } = await supabaseAdmin
    .from("coin_transactions")
    .select("id")
    .ilike("note", `%${input.orderId}%`)
    .limit(1);
  if (existingByOrder && existingByOrder.length > 0) {
    throw new Error("Coins for this order have already been credited.");
  }

  const { data: existingByUtr } = await supabaseAdmin
    .from("coin_transactions")
    .select("id")
    .ilike("note", `%UTR: ${cleanUtr}%`)
    .limit(1);
  if (existingByUtr && existingByUtr.length > 0) {
    throw new Error("This UTR has already been used to credit coins.");
  }

  const coinsToCredit = Math.floor(Number(target.amount));
  if (!Number.isFinite(coinsToCredit) || coinsToCredit <= 0) {
    throw new Error("Invalid deposit amount.");
  }

  const { error } = await supabaseAdmin.rpc("apply_coin_change", {
    _user: target.userId,
    _amount: coinsToCredit,
    _reason: "admin_adjustment",
    _challenge: null as unknown as string,
    _by: input.adminId,
    _note: `Coin purchase via UPI (${target.orderId}, UTR: ${cleanUtr})`,
  });
  if (error) failFrom(error);

  target.status = "TXN_SUCCESS";
  target.utr = cleanUtr;
  target.updatedAt = new Date().toISOString();
  await writeDepositOrders(orders);
  return target;
}

export async function manualRejectDepositOrder(input: {
  orderId: string;
  reason: string;
}): Promise<DepositOrderRecord & { adminNote?: string }> {
  const cleanReason = input.reason.trim();
  if (!cleanReason) throw new Error("Rejection reason is required.");

  const orders = (await readDepositOrders()) as Array<DepositOrderRecord & { adminNote?: string }>;
  const target = orders.find((o) => o.orderId === input.orderId);
  if (!target) throw new Error("Deposit order not found.");
  if (target.status === "TXN_SUCCESS") {
    throw new Error("Cannot reject an already approved deposit.");
  }

  target.status = "FAILED";
  target.adminNote = cleanReason;
  target.updatedAt = new Date().toISOString();
  await writeDepositOrders(orders);
  return target;
}

const MXPAY_CREATE_URL = "https://mxpay.vip/api/public/v1/order/create";

function getPayhubKey(): string {
  const key = process.env["PAYHUB_KEY"]?.trim();
  if (!key) {
    throw new Error("Payment gateway is not configured (missing PAYHUB_KEY).");
  }
  return key;
}

export async function createMxPayOrder(input: {
  userId: string;
  amount: number;
  customerMobile?: string | undefined;
  redirectUrl?: string | undefined;
  callbackUrl?: string | undefined;
}): Promise<MxPayOrderResponse> {
  if (!Number.isFinite(input.amount) || input.amount <= 0) {
    throw new Error("Amount must be greater than 0.");
  }

  const savedLink = await readPaymentLink(input.userId, input.amount);
  const existingOrders = savedLink ? [savedLink] : await readDepositOrders();
  const reusable = existingOrders.find(
    (o) =>
      o.userId === input.userId &&
      Number(o.requestedAmount ?? o.amount) === input.amount &&
      o.status === "PENDING" &&
      Boolean(o.paymentUrl),
  );
  if (reusable && reusable.paymentUrl) {
    if (!savedLink) await savePaymentLink(reusable);
    return {
      order_id: reusable.orderId,
      provider: "UPI",
      merchant_account_id: "",
      account_label: "",
      amount: reusable.amount,
      template: "",
      payment_url: reusable.paymentUrl,
      link_token: "",
      expires_at: reusable.expiresAt ?? "",
    };
  }

  const body: Record<string, unknown> = {
    amount: input.amount,
    remark1: input.userId,
    remark2: "Ludo Royale coin purchase",
  };

  if (input.customerMobile && /^\d{10}$/.test(input.customerMobile)) {
    body["customer_mobile"] = input.customerMobile;
  }
  if (input.redirectUrl) {
    body["redirect_url"] = input.redirectUrl;
  }
  if (input.callbackUrl) {
    body["callback_url"] = input.callbackUrl;
  }

  const apiKey = await resolveMxPayApiKey();
  const response = await fetch(MXPAY_CREATE_URL, {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Payment gateway error (${response.status}).`);
  }

  const json = (await response.json()) as {
    status?: boolean;
    data?: MxPayOrderResponse;
    message?: string;
  };
  if (!json.status || !json.data?.order_id || !json.data?.payment_url) {
    throw new Error(json.message || "Could not create payment order.");
  }

  pendingOrders.set(json.data.order_id, {
    userId: input.userId,
    amount: json.data.amount,
    status: "PENDING",
    createdAt: Date.now(),
  });

  const now = new Date().toISOString();
  const orders = await readDepositOrders();
  const storedOrder: DepositOrderRecord = {
    orderId: json.data.order_id,
    userId: input.userId,
    amount: json.data.amount,
    requestedAmount: input.amount,
    status: "PENDING",
    paymentUrl: json.data.payment_url,
    expiresAt: json.data.expires_at,
    createdAt: now,
    updatedAt: now,
  };
  await savePaymentLink(storedOrder);
  orders.unshift(storedOrder);
  await writeDepositOrders(orders.slice(0, 200)).catch(() => {});

  return json.data;
}

export async function getOrderStatusForUser(
  orderId: string,
  userId: string,
): Promise<{ status: MxPayTxnStatus; utr?: string | undefined }> {
  const saved = await readSavedOrder(orderRecordPath(orderId));
  if (saved && saved.userId !== userId) throw new Error("Payment order not found.");
  if (saved && saved.status !== "PENDING") return { status: saved.status, utr: saved.utr };
  const record = pendingOrders.get(orderId);
  if (record && record.userId === userId && record.status !== "PENDING") {
    return { status: record.status, utr: record.utr };
  }

  const { data: tx } = await supabaseAdmin
    .from("coin_transactions")
    .select("note")
    .eq("user_id", userId)
    .ilike("note", `%${orderId}%`)
    .limit(1)
    .maybeSingle();

  if (tx) {
    const utrMatch = tx.note?.match(/UTR:\s*([^)]+)/i);
    return { status: "TXN_SUCCESS", utr: utrMatch?.[1]?.trim() };
  }

  if (record && record.userId === userId) {
    return { status: record.status, utr: record.utr };
  }

  return { status: "PENDING" };
}

export async function handleMxPayCallback(payload: MxPayCallbackPayload): Promise<{ ok: boolean }> {
  const orderId = payload?.data?.order_id ?? payload?.order_id;
  if (!z.string().min(1).max(200).regex(/^[A-Za-z0-9_-]+$/).safeParse(orderId).success || !orderId) {
    return { ok: false };
  }
  const orders = await readDepositOrders();
  const storedOrder =
    (await readSavedOrder(orderRecordPath(orderId))) ?? orders.find((o) => o.orderId === orderId);
  // A callback is only a notification, never proof of payment or ownership.
  if (!storedOrder || storedOrder.orderId !== orderId) return { ok: false };
  const incomingStatus =
    payload?.data?.txn_status ??
    (typeof payload?.status === "string" ? payload.status : undefined);
  if (
    incomingStatus &&
    ["FAILED", "EXPIRED", "CANCELLED"].includes(incomingStatus) &&
    storedOrder.status !== "TXN_SUCCESS"
  ) {
    storedOrder.status = "FAILED";
    storedOrder.updatedAt = new Date().toISOString();
    const savedLink = await readPaymentLink(
      storedOrder.userId,
      storedOrder.requestedAmount ?? storedOrder.amount,
    );
    if (!savedLink || savedLink.orderId === orderId) await savePaymentLink(storedOrder);
    else await saveOrderRecord(storedOrder);
    const index = orders.findIndex((o) => o.orderId === orderId);
    if (index >= 0) orders[index] = storedOrder;
    else orders.unshift(storedOrder);
    await writeDepositOrders(orders);
    pendingOrders.set(orderId, {
      userId: storedOrder.userId,
      amount: storedOrder.amount,
      status: "FAILED",
      createdAt: Date.parse(storedOrder.createdAt),
    });
    return { ok: true };
  }

  const response = await fetch("https://mxpay.vip/api/public/v1/order/status", {
    method: "POST",
    headers: { "x-api-key": await resolveMxPayApiKey(), "Content-Type": "application/json" },
    body: JSON.stringify({ order_id: orderId }),
    redirect: "manual",
  });
  if (!response.ok) return { ok: false };
  const verified = z.object({
    status: z.literal(true),
    data: z.object({
      order_id: z.literal(orderId),
      amount: z.number().finite().positive(),
      txn_status: z.enum(["PENDING", "TXN_SUCCESS", "FAILED", "EXPIRED", "CANCELLED"]),
      utr: z.string().max(100).optional(),
    }),
  }).safeParse(await response.json());
  if (!verified.success || Math.round(verified.data.data.amount * 100) !== Math.round(storedOrder.amount * 100))
    return { ok: false };
  const { txn_status: txnStatus, utr } = verified.data.data;
  if (txnStatus === "TXN_SUCCESS") {
    const coins = Math.floor(storedOrder.requestedAmount ?? storedOrder.amount);
    const { error } = await supabaseAdmin.rpc("credit_verified_payment", {
      _order_id: orderId, _user: storedOrder.userId, _coins: coins, _utr: utr ?? "",
    });
    if (error) failFrom(error);
  }
  // Never let stale notifications regress an already successful order.
  if (storedOrder.status === "TXN_SUCCESS" && txnStatus !== "TXN_SUCCESS") return { ok: true };
  const normalizedStatus: MxPayTxnStatus = txnStatus === "EXPIRED" ? "FAILED" : txnStatus;
  storedOrder.status = normalizedStatus;
  if (utr) storedOrder.utr = utr;
  storedOrder.updatedAt = new Date().toISOString();
  const savedLink = await readPaymentLink(storedOrder.userId, storedOrder.requestedAmount ?? storedOrder.amount);
  if (!savedLink || savedLink.orderId === orderId) await savePaymentLink(storedOrder);
  else await saveOrderRecord(storedOrder);
  const index = orders.findIndex((o) => o.orderId === orderId);
  if (index >= 0) orders[index] = storedOrder;
  await writeDepositOrders(orders);
  pendingOrders.set(orderId, {
    userId: storedOrder.userId, amount: storedOrder.amount, status: normalizedStatus,
    createdAt: Date.parse(storedOrder.createdAt), ...(utr ? { utr } : {}),
  });
  return { ok: true };
}
