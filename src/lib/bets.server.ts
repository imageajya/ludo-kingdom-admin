import { supabaseAdmin } from "@/integrations/supabase/client.server";

import { proofExtension } from "./match-proof";
import { sendPhotoToTelegram } from "./kyc.server";
import { creditReferralBonusOnWin } from "./referrals.server";

interface DbError {
  code?: string;
  message: string;
}

/** Messages raised by our own database rules are safe to show; anything else is not. */
export function failFrom(error: DbError): never {
  if (error.code === "P0001") throw new Error(error.message);
  console.error("[bets]", error);
  throw new Error("Something went wrong. Please try again.");
}

export async function createBet(
  userId: string,
  amount: number,
  roomCode: string,
  gameType: string,
) {
  const { data, error } = await supabaseAdmin.rpc("create_typed_challenge", {
    _user: userId,
    _amount: amount,
    _room_code: roomCode,
    _game_type: gameType,
  });
  if (error) failFrom(error);
  return { id: data };
}

export async function acceptBet(userId: string, betId: string) {
  const { error } = await supabaseAdmin.rpc("accept_challenge", {
    _user: userId,
    _challenge: betId,
  });
  if (error) failFrom(error);
  return { ok: true, id: betId };
}

export async function cancelOpenBet(userId: string, betId: string) {
  const { error } = await supabaseAdmin.rpc("cancel_open_challenge", {
    _user: userId,
    _challenge: betId,
  });
  if (error) failFrom(error);
  if (claim === "lost") {
    const { data: bet } = await supabaseAdmin
      .from("challenges")
      .select("creator_id,opponent_id,status")
      .eq("id", betId)
      .maybeSingle();
    if (bet && bet.opponent_id && bet.status !== "completed" && bet.status !== "cancelled") {
      const winnerId = bet.creator_id === userId ? bet.opponent_id : bet.creator_id;
      const { data: adminRole } = await supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin")
        .limit(1)
        .maybeSingle();
      const settledBy = adminRole?.user_id ?? userId;
      const { error: settleErr } = await supabaseAdmin.rpc("settle_challenge", {
        _challenge: betId,
        _winner: winnerId,
        _by: settledBy,
      });
      if (!settleErr) {
        await creditReferralBonusOnWin({ adminId: settledBy, betId, winnerId }).catch(() => {});
      }
    }
  }
  return { ok: true };
}

export async function changeRoomCode(userId: string, betId: string, roomCode: string) {
  const { error } = await supabaseAdmin.rpc("set_room_code", {
    _user: userId,
    _challenge: betId,
    _room_code: roomCode,
  });
  if (error) failFrom(error);
  if (claim === "lost") {
    const { data: bet } = await supabaseAdmin
      .from("challenges")
      .select("creator_id,opponent_id,status")
      .eq("id", betId)
      .maybeSingle();
    if (bet && bet.opponent_id && bet.status !== "completed" && bet.status !== "cancelled") {
      const winnerId = bet.creator_id === userId ? bet.opponent_id : bet.creator_id;
      const { data: adminRole } = await supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin")
        .limit(1)
        .maybeSingle();
      const settledBy = adminRole?.user_id ?? userId;
      const { error: settleErr } = await supabaseAdmin.rpc("settle_challenge", {
        _challenge: betId,
        _winner: winnerId,
        _by: settledBy,
      });
      if (!settleErr) {
        await creditReferralBonusOnWin({ adminId: settledBy, betId, winnerId }).catch(() => {});
      }
    }
  }
  return { ok: true };
}

export async function submitResult(
  userId: string,
  betId: string,
  claim: "won" | "lost" | "cancel",
  screenshot: File | null,
) {
  let path: string | null = null;
  if (claim === "won") {
    if (!screenshot) throw new Error("Upload your win screenshot before reporting I won");
    const { data: bet, error: lookupError } = await supabaseAdmin
      .from("challenges")
      .select("creator_id,opponent_id,creator_claim,opponent_claim,status")
      .eq("id", betId)
      .maybeSingle();
    if (lookupError) failFrom(lookupError);
    if (
      !bet ||
      ![bet.creator_id, bet.opponent_id].includes(userId) ||
      !["matched", "disputed"].includes(bet.status)
    )
      throw new Error("This challenge is not waiting for your result");
    if ((bet.creator_id === userId ? bet.creator_claim : bet.opponent_claim) !== null)
      throw new Error("Your result has already been submitted");
    const bytes = new Uint8Array(await screenshot.arrayBuffer());
    proofExtension(bytes, screenshot.type);
    const { data: authData } = await supabaseAdmin.auth.admin.getUserById(userId).catch(() => ({ data: null }));
    const rawContact = authData?.user?.phone || authData?.user?.email || "";
    const digits = rawContact.replace(/\D/g, "");
    let userLabel = digits.length >= 10 ? digits.slice(-10) : "";
    if (!userLabel) {
      const { data: prof } = await supabaseAdmin
        .from("profiles")
        .select("display_name")
        .eq("id", userId)
        .maybeSingle();
      userLabel = prof?.display_name || userId;
    }
    const fileId = await sendPhotoToTelegram({
      bytes,
      mime: screenshot.type,
      caption: `Match Win Screenshot\nBet ID: ${betId}\nMobile: ${userLabel}`,
      filename: `match-${betId}.jpg`,
    });
    if (!fileId) {
      throw new Error("Screenshot upload to Telegram failed. Please try again.");
    }
    path = `${userId}/${betId}/tg_${fileId}.jpg`;
  }
  const { error } = await supabaseAdmin.rpc("submit_result_with_proof", {
    _user: userId,
    _challenge: betId,
    _claim: claim,
    _proof: path as unknown as string,
  });
  if (error) {
    if (
      claim === "won" &&
      path &&
      error.message.includes("Upload your win screenshot before reporting I won")
    ) {
      const { data: bet } = await supabaseAdmin
        .from("challenges")
        .select("creator_id,opponent_id,creator_claim,opponent_claim,status")
        .eq("id", betId)
        .maybeSingle();
      if (!bet) failFrom(error);
      const isCreator = bet.creator_id === userId;
      const otherClaim = isCreator ? bet.opponent_claim : bet.creator_claim;
      const nextStatus = otherClaim === "won" ? "disputed" : bet.status;
      const { error: updateErr } = await supabaseAdmin
        .from("challenges")
        .update(
          isCreator
            ? { creator_claim: "won", creator_proof: path, status: nextStatus }
            : { opponent_claim: "won", opponent_proof: path, status: nextStatus },
        )
        .eq("id", betId);
      if (updateErr) failFrom(updateErr);
    } else {
      failFrom(error);
    }
  }
  // The atomic report function alone decides whether both reports permit settlement.
  const { data: settled } = await supabaseAdmin
    .from("challenges")
    .select("status,winner_id")
    .eq("id", betId)
    .maybeSingle();
  if (settled?.status === "completed" && settled.winner_id) {
    await creditReferralBonusOnWin({ adminId: userId, betId, winnerId: settled.winner_id }).catch(() => {});
  }
  if (claim === "lost") {
    const { data: bet } = await supabaseAdmin
      .from("challenges")
      .select("creator_id,opponent_id,status")
      .eq("id", betId)
      .maybeSingle();
    if (bet && bet.opponent_id && bet.status !== "completed" && bet.status !== "cancelled") {
      const winnerId = bet.creator_id === userId ? bet.opponent_id : bet.creator_id;
      const { data: adminRole } = await supabaseAdmin
        .from("user_roles")
        .select("user_id")
        .eq("role", "admin")
        .limit(1)
        .maybeSingle();
      const settledBy = adminRole?.user_id ?? userId;
      const { error: settleErr } = await supabaseAdmin.rpc("settle_challenge", {
        _challenge: betId,
        _winner: winnerId,
        _by: settledBy,
      });
      if (!settleErr) {
        await creditReferralBonusOnWin({ adminId: settledBy, betId, winnerId }).catch(() => {});
      }
    }
  }
  return { ok: true };
}
