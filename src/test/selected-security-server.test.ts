// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), download: vi.fn(), upload: vi.fn(), lookup: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  rpc: mocks.rpc,
  from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.lookup }) }) }),
  storage: {
    getBucket: async () => ({ data: { id: "test" } }),
    from: () => ({ download: mocks.download, upload: mocks.upload }),
  },
} }));
import { saveMxPaySettings } from "@/lib/mxpay-config.server";
import { submitResult } from "@/lib/bets.server";
import { claimReferral, creditReferralBonusOnWin } from "@/lib/referrals.server";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.rpc.mockResolvedValue({ data: null, error: null });
  mocks.lookup.mockResolvedValue({ data: { status: "matched", winner_id: null }, error: null });
  mocks.upload.mockResolvedValue({ error: null });
  mocks.download.mockImplementation(async (path: string) => ({
    data: new Blob([JSON.stringify(path === "invite-codes.json" ? { referrer: "abcd1234" } : { winner: { referrerId: "referrer" } })]), error: null,
  }));
});
afterEach(() => vi.unstubAllEnvs());

describe("Selected server security rules", () => {
  it("refuses saving a payment key without a private encryption secret", async () => {
    vi.stubEnv("MXPAY_CONFIG_ENCRYPTION_SECRET", "");
    vi.stubEnv("BLACKSMS_CONFIG_ENCRYPTION_SECRET", "");
    await expect(saveMxPaySettings("synthetic-test-key")).rejects.toThrow("encryption is not configured");
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("encrypts saved payment credentials using the configured secret", async () => {
    vi.stubEnv("MXPAY_CONFIG_ENCRYPTION_SECRET", "synthetic-test-encryption-secret");
    await expect(saveMxPaySettings("synthetic-test-key")).resolves.toEqual({ ok: true });
    const blob = mocks.upload.mock.calls[0]?.[1] as Blob;
    const text = await blob.text();
    expect(text).not.toContain("synthetic-test-key");
    expect(JSON.parse(text).apiKeyCiphertext).toMatch(/^v1\./);
  });

  it("does not choose a winner or pay referral coins for a lone loss through the server action", async () => {
    await expect(submitResult("loser", "match", "lost", null)).resolves.toEqual({ ok: true });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("submit_result_with_proof", {
      _user: "loser", _challenge: "match", _claim: "lost", _proof: null,
    });
  });

  it("rejects a raw account ID rather than accepting it as a referral code", async () => {
    expect(await claimReferral("player", "referrer")).toEqual({ ok: false });
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("accepts only an issued referral code and stores its matched owner", async () => {
    expect(await claimReferral("player", "ABCD1234")).toEqual({ ok: true });
    const blob = mocks.upload.mock.calls[0]?.[1] as Blob;
    expect(JSON.parse(await blob.text()).player.referrerId).toBe("referrer");
  });

  it("routes referral payouts through the verified completed-match function", async () => {
    await creditReferralBonusOnWin({ adminId: "caller", betId: "match", winnerId: "winner" });
    expect(mocks.rpc).toHaveBeenCalledExactlyOnceWith("credit_match_referral", {
      _challenge: "match", _winner: "winner", _referrer: "referrer", _by: "caller",
    });
  });

  it("does not reward a legacy referral target without an issued invitation", async () => {
    mocks.download.mockImplementation(async (path: string) => ({
      data: new Blob([JSON.stringify(path === "invite-codes.json" ? {} : { winner: { referrerId: "referrer" } })]), error: null,
    }));
    await creditReferralBonusOnWin({ adminId: "caller", betId: "match", winnerId: "winner" });
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});