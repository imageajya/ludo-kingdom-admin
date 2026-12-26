import { describe, expect, it } from "vitest";
import { calculateWalletBreakdown, type WalletLedgerEntry } from "@/lib/wallet-breakdown";

function entry(
  id: string,
  amount: number,
  reason: string,
  options: { note?: string; challengeId?: string } = {},
): WalletLedgerEntry {
  return {
    id,
    amount,
    reason,
    note: options.note ?? null,
    challenge_id: options.challengeId ?? null,
    created_at: `2026-12-26T00:00:${id}.000Z`,
  };
}

describe("wallet breakdown", () => {
  it("keeps a new 119-coin purchase entirely in Deposit Wallet", () => {
    const result = calculateWalletBreakdown(169, [
      entry("01", 100, "admin_adjustment", { note: "Coin purchase via UPI (ORDER-1)" }),
      entry("02", 100, "bet_won"),
      entry("03", -150, "bet_placed", { challengeId: "challenge-1" }),
      entry("04", 119, "admin_adjustment", { note: "Coin purchase via UPI (ORDER-2)" }),
    ]);

    expect(result).toEqual({ totalCoins: 169, depositWallet: 119, withdrawableWallet: 50 });
  });

  it("returns a refunded bet to the wallets that originally funded it", () => {
    const result = calculateWalletBreakdown(200, [
      entry("01", 100, "admin_adjustment", { note: "Coin purchase via UPI (ORDER-1)" }),
      entry("02", 100, "bet_won"),
      entry("03", -150, "bet_placed", { challengeId: "challenge-1" }),
      entry("04", 150, "bet_refund", { challengeId: "challenge-1" }),
    ]);

    expect(result).toEqual({ totalCoins: 200, depositWallet: 100, withdrawableWallet: 100 });
  });

  it("counts winnings and referral bonuses as withdrawable, not purchases", () => {
    const result = calculateWalletBreakdown(175, [
      entry("01", 100, "admin_adjustment", { note: "Coin purchase via UPI (ORDER-1)" }),
      entry("02", 25, "admin_adjustment", { note: "1% referral bonus" }),
      entry("03", 50, "bet_won"),
    ]);

    expect(result).toEqual({ totalCoins: 175, depositWallet: 100, withdrawableWallet: 75 });
  });

  it("restores a rejected withdrawal to Withdrawable Wallet", () => {
    const result = calculateWalletBreakdown(200, [
      entry("01", 200, "bet_won"),
      entry("02", -75, "admin_adjustment", { note: "Withdrawal request WD-1 (UPI)" }),
      entry("03", 75, "admin_adjustment", { note: "Withdrawal rejected & refunded (WD-1)" }),
    ]);

    expect(result).toEqual({ totalCoins: 200, depositWallet: 0, withdrawableWallet: 200 });
  });

  it("does not make untracked legacy coins withdrawable", () => {
    expect(calculateWalletBreakdown(500, [])).toEqual({
      totalCoins: 500,
      depositWallet: 500,
      withdrawableWallet: 0,
    });
  });
});
