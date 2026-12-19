import { z } from "zod";
import { gameTypeSchema } from "./game-types";

/** The owner's rule: a bet is never smaller than this, whatever the admin sets. */
export const MIN_BET = 50;
export const MAX_BET = 1_000_000;
export const ROOM_CODE_PATTERN = /^[0-9]{6,10}$/;

/** The smallest bet allowed right now: the admin's setting, never below 50. */
export function minimumBet(adminMinimum: number | null | undefined): number {
  return Math.max(MIN_BET, Math.floor(adminMinimum ?? MIN_BET));
}

/** Coins the site keeps from a finished 1v1 bet. */
export function commissionFor(amount: number, commissionPercent: number): number {
  return Math.floor((amount * 2 * commissionPercent) / 100);
}

/** Coins the winner receives: both players' amounts minus the site's commission. */
export function winnerPrize(amount: number, commissionPercent: number): number {
  return amount * 2 - commissionFor(amount, commissionPercent);
}

/** Whether a wallet holds enough coins to create or accept a bet. */
export function canAfford(walletCoins: number, amount: number): boolean {
  return walletCoins >= amount;
}

export const roomCodeSchema = z
  .string()
  .trim()
  .regex(ROOM_CODE_PATTERN, "Enter the room code from your Ludo app (6 to 10 digits)");

export const betInputSchema = z.object({
  gameType: gameTypeSchema,
  amount: z
    .number()
    .int("Use a whole number of coins")
    .min(MIN_BET, `Minimum bet is ${MIN_BET} coins`)
    .max(MAX_BET, "That bet is too large"),
  roomCode: roomCodeSchema,
});
