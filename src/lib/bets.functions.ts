import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { betInputSchema, roomCodeSchema } from "./bet-rules";
import { acceptBet, cancelOpenBet, changeRoomCode, createBet, submitResult } from "./bets.server";

import { resultForm } from "./match-proof";

const betId = z.object({ betId: z.string().uuid() });

export const createBetFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => betInputSchema.parse(d))
  .handler(async ({ data, context }) =>
    createBet(context.userId, data.amount, data.roomCode, data.gameType),
  );

export const acceptBetFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => betId.parse(d))
  .handler(async ({ data, context }) => acceptBet(context.userId, data.betId));

export const cancelOpenBetFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => betId.parse(d))
  .handler(async ({ data, context }) => cancelOpenBet(context.userId, data.betId));

export const changeRoomCodeFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => betId.extend({ roomCode: roomCodeSchema }).parse(d))
  .handler(async ({ data, context }) => changeRoomCode(context.userId, data.betId, data.roomCode));

export const submitResultFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(resultForm)
  .handler(async ({ data, context }) =>
    submitResult(context.userId, data.betId, data.claim, data.screenshot),
  );
