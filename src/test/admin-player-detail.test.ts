// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { playerMatchOutcome, playerReportInput } from "@/lib/admin-player";
const mocks = vi.hoisted(() => ({ admin: vi.fn(), download: vi.fn(), rpc: vi.fn(), kyc: vi.fn(), deposits: vi.fn(), withdrawals: vi.fn(), photo: vi.fn() }));
vi.mock("@/lib/admin.server", () => ({ assertAdmin: mocks.admin }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { storage: { from: () => ({ download: mocks.download }) }, rpc: mocks.rpc } }));
vi.mock("@/lib/kyc.server", () => ({ getUserKyc: mocks.kyc, fetchTelegramPhoto: mocks.photo }));
vi.mock("@/lib/mxpay.server", () => ({ listAllDepositOrders: mocks.deposits }));
vi.mock("@/lib/withdrawals.server", () => ({ listUserWithdrawals: mocks.withdrawals }));
import { readAdminPlayer, readAdminPlayerPhoto } from "@/lib/admin-player.server";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
const client = {} as SupabaseClient<Database>;
const input = { playerId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", page: 1, outcome: "all" as const, view: false };
const report = () => ({ profile: { id: input.playerId }, totals: { credits: 80, debits: 50, transactions: 2 }, matches: { won: 1 }, transactions: [{ amount: 80 }], history: [{ id: "match" }], matchTotal: 1 });
beforeEach(() => {
  vi.resetAllMocks();
  mocks.admin.mockResolvedValue(undefined);
  mocks.download.mockResolvedValue({ data: new Blob(["{}"]), error: null });
  mocks.rpc.mockImplementation(() => Promise.resolve({ data: report(), error: null }));
  mocks.kyc.mockResolvedValue(null);
  mocks.deposits.mockResolvedValue([]);
  mocks.withdrawals.mockResolvedValue([]);
});
describe("Admin player detail access", () => {
  it("refuses non-admins before reading private data", async () => {
    mocks.admin.mockRejectedValue(new Error("Only admins can do this"));
    await expect(readAdminPlayer(client, "caller", input)).rejects.toThrow("Only admins");
    expect(mocks.download).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("refuses admins without Users permission", async () => {
    mocks.download.mockResolvedValue({ data: new Blob(['{"caller":["kyc"]}']), error: null });
    await expect(readAdminPlayer(client, "caller", input)).rejects.toThrow("permission to view players");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("does not expose sections outside the admin's permissions", async () => {
    mocks.download.mockResolvedValue({ data: new Blob(['{"caller":["players"]}']), error: null });
    const result = await readAdminPlayer(client, "caller", input);
    expect(result.report.totals).toBeNull();
    expect(result.report.matches).toBeNull();
    expect(result.report.transactions).toEqual([]);
    expect(result.report.history).toEqual([]);
    expect(mocks.kyc).not.toHaveBeenCalled();
    expect(mocks.deposits).not.toHaveBeenCalled();
    expect(mocks.withdrawals).not.toHaveBeenCalled();
  });
  it("fails closed when permissions cannot be read", async () => {
    mocks.download.mockResolvedValue({ data: null, error: { statusCode: "500", message: "Unavailable" } });
    await expect(readAdminPlayer(client, "caller", input)).rejects.toThrow("Could not verify");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("passes the verified admin identity to the audited read-only view", async () => {
    await readAdminPlayer(client, "verified-admin", { ...input, view: true });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("admin_player_report", { _by: "verified-admin", _player: input.playerId, _page: 1, _outcome: "all", _view: true });
  });
  it("never includes another player's deposit records", async () => {
    mocks.deposits.mockResolvedValue([{ userId: "other", orderId: "private", createdAt: "2026-01-01" }, { userId: input.playerId, orderId: "own", createdAt: "2026-01-02" }]);
    const result = await readAdminPlayer(client, "caller", input);
    expect(result.deposits.map((d) => d.orderId)).toEqual(["own"]);
    expect(result.depositTotal).toBe(1);
  });
});
describe("Settled player outcomes", () => {
  it("labels a settled win only for the actual winner", () => expect(playerMatchOutcome("completed", "player", "player")).toBe("Won"));
  it("labels a settled loss only with another winner", () => expect(playerMatchOutcome("completed", "other", "player")).toBe("Lost"));
  it("never treats disputed or unfinished matches as losses", () => {
    expect(playerMatchOutcome("disputed", null, "player")).toBe("Under review");
    expect(playerMatchOutcome("matched", null, "player")).toBe("In progress");
    expect(playerMatchOutcome("completed", null, "player")).toBe("No winner recorded");
  });
  it("rejects invalid player IDs and invalid filters", () => {
    expect(playerReportInput.safeParse({ ...input, playerId: "invalid" }).success).toBe(false);
    expect(playerReportInput.safeParse({ ...input, outcome: "any" }).success).toBe(false);
  });
});

describe("Private KYC photos", () => {
  it("refuses another player's photo reference before contacting Telegram", async () => {
    mocks.kyc.mockResolvedValue({ telegramFileIds: ["own-photo"] });
    await expect(readAdminPlayerPhoto(client, "caller", input.playerId, "other-photo")).rejects.toThrow("Photo not found");
    expect(mocks.photo).not.toHaveBeenCalled();
  });
  it("requires KYC permission as well as admin Users permission", async () => {
    mocks.download.mockResolvedValue({ data: new Blob(['{"caller":["players"]}']), error: null });
    await expect(readAdminPlayerPhoto(client, "caller", input.playerId, "photo")).rejects.toThrow("permission to view KYC");
    expect(mocks.photo).not.toHaveBeenCalled();
  });
  it("returns only an authorized photo through the protected handler", async () => {
    mocks.kyc.mockResolvedValue({ telegramFileIds: ["own-photo"] });
    mocks.photo.mockResolvedValue(new Response(new Uint8Array([1, 2]), { headers: { "Content-Type": "image/jpeg" } }));
    expect(await readAdminPlayerPhoto(client, "caller", input.playerId, "own-photo")).toBe("data:image/jpeg;base64,AQI=");
    expect(mocks.photo).toHaveBeenCalledWith("own-photo");
  });
});
