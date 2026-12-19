import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ download: vi.fn(), upload: vi.fn(), key: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    storage: {
      getBucket: async () => ({ data: {} }),
      from: () => ({ download: mocks.download, upload: mocks.upload }),
    },
  },
}));
vi.mock("@/lib/bets.server", () => ({ failFrom: vi.fn() }));
vi.mock("@/lib/mxpay-config.server", () => ({ resolveMxPayApiKey: mocks.key }));
import { createMxPayOrder, handleMxPayCallback, type DepositOrderRecord } from "@/lib/mxpay.server";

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

describe("same-player pending MXPay link reuse", () => {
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
    await handleMxPayCallback({ order_id: original.orderId, status: "FAILED" });
    expect(files.get("pending-links/player-a/99.json")).toMatchObject({ status: "FAILED" });
    await createMxPayOrder({ userId: "player-a", amount: 99 });
    expect(request).toHaveBeenCalledTimes(1);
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
    await handleMxPayCallback({ order_id: original.orderId, status: "FAILED" });
    await createMxPayOrder({ userId: "player-a", amount: 100 });
    expect(request).toHaveBeenCalledTimes(1);
  });
  it("updates a pending link even after the history entry is removed", async () => {
    await createMxPayOrder({ userId: "player-a", amount: 100 });
    files.set("deposit-orders.json", []);
    await handleMxPayCallback({ order_id: original.orderId, status: "EXPIRED" });
    await createMxPayOrder({ userId: "player-a", amount: 100 });
    expect(request).toHaveBeenCalledTimes(1);
  });
});
