import { describe, expect, it } from "vitest";
import { betInputSchema } from "@/lib/bet-rules";
import { availableGameTypes, gameCategories } from "@/lib/game-types";

describe("Challenge game selection", () => {
  const input = { amount: 50, roomCode: "123456" };
  it("requires a game type when creating a challenge", () => {
    expect(betInputSchema.safeParse(input).success).toBe(false);
    expect(betInputSchema.safeParse({ ...input, gameType: "" }).success).toBe(false);
  });
  it("accepts every requested 1v1 variant", () => {
    expect(availableGameTypes).toHaveLength(19);
    for (const gameType of availableGameTypes) {
      expect(betInputSchema.parse({ ...input, gameType }).gameType).toBe(gameType);
    }
  });
  it("keeps Team game list-only and rejects unknown game types", () => {
    const team = gameCategories.find((category) => category.id === "team")!;
    expect(betInputSchema.safeParse({ ...input, gameType: team.games[0]!.name }).success).toBe(
      false,
    );
    expect(betInputSchema.safeParse({ ...input, gameType: "Invented game" }).success).toBe(false);
  });
});
