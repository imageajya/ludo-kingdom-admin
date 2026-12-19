import type { SupabaseClient } from "@supabase/supabase-js";

import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { failFrom } from "./bets.server";
import { readAllAdminPermissions } from "./admin-permissions.server";
import { creditReferralBonusOnWin } from "./referrals.server";

/** Checks the role as the signed-in caller, before any privileged work. */
export async function assertAdmin(supabase: SupabaseClient<Database>, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error || data !== true) throw new Error("Only admins can do this");
}

export async function adjustCoins(adminId: string, userId: string, amount: number, note: string) {
  const { error } = await supabaseAdmin.rpc("apply_coin_change", {
    _user: userId,
    _amount: amount,
    _reason: "admin_adjustment",
    // No bet is linked to an admin change; the generated type omits null.
    _challenge: null as unknown as string,
    _by: adminId,
    _note: note,
  });
  if (error) failFrom(error);
  return { ok: true };
}

export async function cleanupCancelledChallenges(adminId: string) {
  const { data, error } = await supabaseAdmin.rpc("cleanup_cancelled_challenges", { _by: adminId });
  if (error) failFrom(error);
  return { removed: data ?? 0 };
}

export async function setBlocked(userId: string, blocked: boolean) {
  const { error } = await supabaseAdmin
    .from("profiles")
    .update({ is_blocked: blocked })
    .eq("id", userId);
  if (error) failFrom(error);
  return { ok: true };
}

export async function setAdminRole(adminId: string, userId: string, makeAdmin: boolean) {
  if (!makeAdmin && adminId === userId) throw new Error("You cannot remove your own admin access");
  if (!makeAdmin) {
    const allPerms = await readAllAdminPermissions();
    if (!allPerms[userId]) {
      throw new Error("Super Admin access cannot be removed.");
    }
  }
  const { error } = makeAdmin
    ? await supabaseAdmin
        .from("user_roles")
        .upsert(
          { user_id: userId, role: "admin" },
          { onConflict: "user_id,role", ignoreDuplicates: true },
        )
    : await supabaseAdmin.from("user_roles").delete().eq("user_id", userId).eq("role", "admin");
  if (error) failFrom(error);
  return { ok: true };
}

export async function settleBet(adminId: string, betId: string, winnerId: string | null) {
  const { error } = await supabaseAdmin.rpc("settle_challenge", {
    _challenge: betId,
    // null cancels the bet and refunds both players; the generated type omits null.
    _winner: winnerId as unknown as string,
    _by: adminId,
  });
  if (error) failFrom(error);
  if (winnerId) {
    await creditReferralBonusOnWin({ adminId, betId, winnerId }).catch(() => {});
  }
  return { ok: true };
}

export interface SettingsInput {
  minBet: number;
  commissionPercent: number;
  signupBonus: number;
  announcement: string;
  adminWhatsapp: string;
}

export async function updateSettings(input: SettingsInput) {
  const { error } = await supabaseAdmin
    .from("app_settings")
    .update({
      min_bet: input.minBet,
      house_cut_percent: input.commissionPercent,
      signup_bonus: input.signupBonus,
      announcement: input.announcement,
      admin_whatsapp: input.adminWhatsapp,
      updated_at: new Date().toISOString(),
    })
    .eq("id", true);
  if (error) failFrom(error);
  return { ok: true };
}
