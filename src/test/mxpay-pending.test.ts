import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ download: vi.fn(), upload: vi.fn(), list: vi.fn(), remove: vi.fn(), key: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    rpc: mocks.rpc,
    storage: {
      getBucket: async () => ({ data: {} }),
      from: () => ({ download: mocks.download, upload: mocks.upload, list: mocks.list, remove: mocks.remove }),
    },
  },
}));
vi.mock("@/lib/bets.server", () => ({ failFrom: vi.fn() }));
vi.mock("@/lib/mxpay-config.server", () => ({ resolveMxPayApiKey: mocks.key }));
import { createMxPayOrder, handleMxPayCallback, cleanupFailedDepositOrders, type DepositOrderRecord } from "@/lib/mxpay.server";

const original: DepositOrderRecord = {
  orderId: "existing-order",
  userId: "player-a",
  amount: 100,
  status: "PENDING",
  paymentUrl: "https://example.test/existing-payment",
  expiresAt: "2026-12-19T13:00:00Z",
  createdAt: "2026-12-19T12:00:00Z",
  updatedAt: "2026-12-19T12:00:00Z",
};
let files: Map<string, unknown>;
let request: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.clearAllMocks();
  files = new Map([["deposit-orders.json", [original]]]);
  mocks.download.mockImplementation(async (path: string) =>
    files.has(path)
      ? { data: { text: async () => JSON.stringify(files.get(path)) }, error: null }
      : { data: null, error: { statusCode: "404", message: "Object not found" } },
  );
  mocks.upload.mockImplementation(async (path: string, blob: Blob) => {
    // jsdom Blob has no text(); use FileReader, as these are synthetic fixtures.
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText(blob);
    });
    files.set(path, JSON.parse(text));
    return { error: null };
  });
  mocks.key.mockResolvedValue("synthetic-test-key");
  mocks.rpc.mockResolvedValue({ error: null, data: true });
  mocks.list.mockImplementation(async (_folder: string, opts: { offset: number; limit: number }) => ({
    error: null,
    data: [...files.keys()].filter((p) => p.startsWith("order-records/")).sort().slice(opts.offset, opts.offset + opts.limit).map((p) => ({ name: p.slice("order-records/".length) })),
  }));
  mocks.remove.mockImplementation(async (paths: string[]) => {
    paths.forEach((path) => files.delete(path));
    return { error: null };
  });
  request = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      status: true,
      data: {
        order_id: "new-order",
        amount: 100,
        payment_url: "https://example.test/new-payment",
        expires_at: "2026-12-19T13:10:00Z",
        provider: "UPI",
      },
    }),
  });
  vi.stubGlobal("fetch", request);
});
afterEach(() => vi.unstubAllGlobals());

function gatewayStatus(status: string, amount = 100, orderId = original.orderId) {
  request.mockResolvedValueOnce({ ok: true, json: async () => ({
    status: true, data: { order_id: orderId, amount, txn_status: status },
  }) });
}

describe("untrusted payment notifications", () => {
  it("rejects a made-up order without trusting a supplied owner or amount", async () => {
    expect(await handleMxPayCallback({ order_id: "fake", status: "TXN_SUCCESS", amount: 50000, remark1: "victim" })).toEqual({ ok: false });
    expect(request).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("ignores a forged success when the authenticated gateway says pending", async () => {
    gatewayStatus("PENDING");
    expect(await handleMxPayCallback({ order_id: original.orderId, status: "TXN_SUCCESS", amount: 50000, remark1: "victim" })).toEqual({ ok: true });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(files.get("deposit-orders.json")).toMatchObject([{ status: "PENDING" }]);
  });
  it("credits only the saved owner and purchased coins after gateway verification", async () => {
    gatewayStatus("TXN_SUCCESS");
    await handleMxPayCallback({ order_id: original.orderId, amount: 50000, remark1: "victim" });
    expect(mocks.rpc).toHaveBeenCalledWith("credit_verified_payment", {
      _order_id: original.orderId, _user: "player-a", _coins: 100, _utr: "",
    });
    expect(request).toHaveBeenCalledWith("https://mxpay.vip/api/public/v1/order/status", expect.objectContaining({
      headers: { "x-api-key": "synthetic-test-key", "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: original.orderId }), redirect: "manual",
    }));
  });
  it.each(["amount", "order", "unavailable"])("rejects %s verification failures without changing history", async (kind) => {
    if (kind === "unavailable") request.mockResolvedValueOnce({ ok: false });
    else gatewayStatus("TXN_SUCCESS", kind === "amount" ? 101 : 100, kind === "order" ? "another" : original.orderId);
    expect(await handleMxPayCallback({ order_id: original.orderId, status: "TXN_SUCCESS" })).toEqual({ ok: false });
    expect(mocks.rpc).not.toHaveBeenCalled();
    expect(files.get("deposit-orders.json")).toEqual([original]);
  });
});

describe("same-player pending MXPay link reuse", () => {
  it("clears only failed, expired and cancelled orders, preserving pending/successful links", async () => {
    const orders = ["FAILED", "EXPIRED", "CANCELLED", "PENDING", "TXN_SUCCESS"].map((status, i) => ({ ...original, orderId: `cleanup-${i}`, amount: i + 10, status }));
    files.set("deposit-orders.json", orders);
    for (const order of orders) {
      files.set(`order-records/${order.orderId}.json`, order);
      files.set(`pending-links/player-a/${order.amount}.json`, order);
    }
    expect(await cleanupFailedDepositOrders()).toEqual({ removed: 3 });
    expect(files.get("deposit-orders.json")).toEqual(orders.slice(3));
    for (let i = 0; i < 3; i++) expect(files.has(`order-records/cleanup-${i}.json`)).toBe(false);
    expect(files.has("pending-links/player-a/13.json")).toBe(true);
    expect(files.has("pending-links/player-a/14.json")).toBe(true);
    expect(request).not.toHaveBeenCalled();
  });
  it("preserves a newer pending link for the same amount", async () => {
    files.set("deposit-orders.json", [{ ...original, status: "FAILED" }]);
    files.set("order-records/existing-order.json", { ...original, status: "FAILED" });
    files.set("pending-links/player-a/100.json", { ...original, orderId: "new-pending" });
    await cleanupFailedDepositOrders();
    expect(files.get("pending-links/player-a/100.json")).toMatchObject({ orderId: "new-pending", status: "PENDING" });
  });
  it("checks older saved records beyond recent history and multiple pages", async () => {
    files.set("deposit-orders.json", []);
    for (let i = 0; i < 105; i++) files.set(`order-records/old-${i}.json`, { ...original, orderId: `old-${i}`, status: "FAILED" });
    expect(await cleanupFailedDepositOrders()).toEqual({ removed: 105 });
    expect([...files.keys()].filter((key) => key.startsWith("order-records/"))).toEqual([]);
  });
  it("reports storage deletion errors instead of reporting success", async () => {
    files.set("order-records/existing-order.json", { ...original, status: "FAILED" });
    mocks.remove.mockResolvedValue({ error: { message: "Unavailable" } });
    await expect(cleanupFailedDepositOrders()).rejects.toThrow("Could not remove payment records");
    expect(files.has("order-records/existing-order.json")).toBe(true);
  });
  it("returns the existing URL and ID without contacting the gateway", async () => {
    const result = await createMxPayOrder({ userId: "player-a", amount: 100 });
    expect(result.order_id).toBe(original.orderId);
    expect(result.payment_url).toBe(original.paymentUrl);
    expect(request).not.toHaveBeenCalled();
    expect(mocks.key).not.toHaveBeenCalled();
  });
  it("keeps reusing the persisted URL after recent history no longer includes it", async () => {
    await createMxPayOrder({ userId: "player-a", amount: 100 });
    files.set("deposit-orders.json", []);
    const result = await createMxPayOrder({ userId: "player-a", amount: 100 });
    expect(result.payment_url).toBe(original.paymentUrl);
    expect(request).not.toHaveBeenCalled();
  });
  it("does not reuse another player's URL", async () => {
    const result = await createMxPayOrder({ userId: "player-b", amount: 100 });
    expect(result.order_id).toBe("new-order");
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("does not reuse a different amount", async () => {
    await createMxPayOrder({ userId: "player-a", amount: 250 });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("reuses the requested amount when the gateway adds fractional rupees", async () => {
    files.set("deposit-orders.json", []);
    request.mockResolvedValue({
      ok: true,
      json: async () => ({
        status: true,
        data: {
          order_id: "adjusted-order",
          amount: 50.02,
          payment_url: "https://example.test/adjusted-payment",
          expires_at: "2026-12-19T13:10:00Z",
          provider: "UPI",
        },
      }),
    });
    const first = await createMxPayOrder({ userId: "player-a", amount: 50 });
    files.set("deposit-orders.json", []);
    const second = await createMxPayOrder({ userId: "player-a", amount: 50 });
    expect(second.payment_url).toBe(first.payment_url);
    expect(second.order_id).toBe(first.order_id);
    expect(second.amount).toBe(50.02);
    expect(files.get("pending-links/player-a/50.json")).toMatchObject({
      amount: 50.02,
      requestedAmount: 50,
    });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("does not confuse an adjusted gateway amount with a separate requested amount", async () => {
    files.set("deposit-orders.json", [{ ...original, requestedAmount: 99, amount: 100 }]);
    await createMxPayOrder({ userId: "player-a", amount: 100 });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("updates the requested-amount link when an adjusted order fails", async () => {
    files.set("deposit-orders.json", [{ ...original, requestedAmount: 99, amount: 100 }]);
    await createMxPayOrder({ userId: "player-a", amount: 99 });
    files.set("deposit-orders.json", []);
    gatewayStatus("FAILED");
    await handleMxPayCallback({ order_id: original.orderId, status: "FAILED" });
    expect(files.get("pending-links/player-a/99.json")).toMatchObject({ status: "FAILED" });
    await createMxPayOrder({ userId: "player-a", amount: 99 });
    expect(request).toHaveBeenCalledTimes(2);
  });
  it.each(["TXN_SUCCESS", "FAILED", "EXPIRED"] as const)(
    "does not reuse a %s order",
    async (status) => {
      files.set("deposit-orders.json", [{ ...original, status }]);
      await createMxPayOrder({ userId: "player-a", amount: 100 });
      expect(request).toHaveBeenCalledTimes(1);
    },
  );
  it("does not create a duplicate when checking saved payments fails", async () => {
    mocks.download.mockResolvedValue({
      data: null,
      error: { statusCode: "503", message: "Unavailable" },
    });
    await expect(createMxPayOrder({ userId: "player-a", amount: 100 })).rejects.toThrow(
      "Could not check existing payments",
    );
    expect(request).not.toHaveBeenCalled();
  });
  it("does not report a link as saved when storage rejects it", async () => {
    files.set("deposit-orders.json", []);
    mocks.upload.mockResolvedValue({ error: { message: "Unavailable" } });
    await expect(createMxPayOrder({ userId: "player-a", amount: 100 })).rejects.toThrow(
      "Could not save the payment link",
    );
  });
  it("updates the reusable record when a failure callback arrives", async () => {
    await createMxPayOrder({ userId: "player-a", amount: 100 });
    gatewayStatus("FAILED");
    await handleMxPayCallback({ order_id: original.orderId, status: "FAILED" });
    await createMxPayOrder({ userId: "player-a", amount: 100 });
    expect(request).toHaveBeenCalledTimes(2);
  });
  it("updates a pending link even after the history entry is removed", async () => {
    await createMxPayOrder({ userId: "player-a", amount: 100 });
    files.set("deposit-orders.json", []);
    gatewayStatus("EXPIRED");
    await handleMxPayCallback({ order_id: original.orderId, status: "EXPIRED" });
    await createMxPayOrder({ userId: "player-a", amount: 100 });
    expect(request).toHaveBeenCalledTimes(2);
  });
});
