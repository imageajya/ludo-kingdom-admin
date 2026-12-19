import { describe, expect, it } from "vitest";

import { betInputSchema, canAfford, minimumBet, winnerPrize } from "@/lib/bet-rules";

describe("Bet rules", () => {
  it("refuses a bet below 50 coins and allows 50", () => {
    expect(
      betInputSchema.safeParse({ amount: 49, gameType: "Classic Ludo Full", roomCode: "12345678" })
        .success,
    ).toBe(false);
    expect(
      betInputSchema.safeParse({ amount: 50, gameType: "Classic Ludo Full", roomCode: "12345678" })
        .success,
    ).toBe(true);
  });

  it("never lets the minimum bet drop below 50", () => {
    expect(minimumBet(10)).toBe(50);
    expect(minimumBet(null)).toBe(50);
    expect(minimumBet(200)).toBe(200);
  });

  it("needs a room code to create a bet", () => {
    expect(
      betInputSchema.safeParse({ amount: 100, gameType: "Classic Ludo Full", roomCode: "" })
        .success,
    ).toBe(false);
    expect(
      betInputSchema.safeParse({ amount: 100, gameType: "Classic Ludo Full", roomCode: "abc" })
        .success,
    ).toBe(false);
  });

  it("needs the full bet amount in the wallet", () => {
    expect(canAfford(99, 100)).toBe(false);
    expect(canAfford(100, 100)).toBe(true);
  });

  it("pays the winner both amounts minus commission", () => {
    expect(winnerPrize(100, 0)).toBe(200);
    expect(winnerPrize(100, 5)).toBe(190);
    expect(winnerPrize(55, 5)).toBe(105); // commission rounds down: floor(5.5) = 5
  });
});
