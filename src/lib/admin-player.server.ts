import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { assertAdmin } from "./admin.server";
import { ALL_ADMIN_PERMISSIONS, type AdminPermission } from "./admin-permissions";
import type { PlayerReport, PlayerReportInput } from "./admin-player";
import { getUserKyc } from "./kyc.server";
import { listAllDepositOrders } from "./mxpay.server";
import { listUserWithdrawals } from "./withdrawals.server";

// Fail closed on storage errors: a failed permissions read must not grant access.
export async function playerDetailPermissions(client: SupabaseClient<Database>, caller: string) {
  await assertAdmin(client, caller);
  const { data, error } = await supabaseAdmin.storage.from("mxpay-config").download("admin-permissions.json");
  let permissions: AdminPermission[];
  if (error) {
    if (!["404"].includes(String(error.statusCode)) && !/not found/i.test(error.message))
      throw new Error("Could not verify admin permissions. Please try again.");
    permissions = ALL_ADMIN_PERMISSIONS;
  } else {
    if (!data) throw new Error("Could not verify admin permissions.");
    const parsed: unknown = JSON.parse(await data.text());
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid admin permissions.");
    const saved = (parsed as Record<string, unknown>)[caller];
    if (saved !== undefined && (!Array.isArray(saved) || !saved.every((p) => ALL_ADMIN_PERMISSIONS.includes(p as AdminPermission))))
      throw new Error("Invalid admin permissions.");
    permissions = saved === undefined ? ALL_ADMIN_PERMISSIONS : saved as AdminPermission[];
  }
  if (!permissions.includes("players")) throw new Error("You do not have permission to view players.");
  return permissions;
}

export async function readAdminPlayer(client: SupabaseClient<Database>, caller: string, input: PlayerReportInput) {
  const permissions = await playerDetailPermissions(client, caller);
  const response = await supabaseAdmin.rpc("admin_player_report", {
    _by: caller, _player: input.playerId, _page: input.page, _outcome: input.outcome, _view: input.view,
  });
  if (response.error || !response.data) throw new Error(response.error?.message ?? "Player not found");
  const report = response.data as unknown as PlayerReport;
  if (!permissions.includes("transactions")) {
    report.totals = null;
    report.transactions = [];
  }
  if (!permissions.includes("bets")) {
    report.matches = null;
    report.history = [];
    report.matchTotal = 0;
  }
  const [kyc, deposits, withdrawals] = await Promise.all([
    permissions.includes("kyc") ? getUserKyc(input.playerId) : null,
    permissions.includes("deposits") ? listAllDepositOrders().then((orders) => orders.filter((order) => order.userId === input.playerId)) : [],
    permissions.includes("withdrawals") ? listUserWithdrawals(input.playerId) : [],
  ]);
  const offset = (input.page - 1) * 20;
  return {
    report, permissions, kyc,
    deposits: deposits.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.orderId.localeCompare(b.orderId)).slice(offset, offset + 20),
    depositTotal: deposits.length,
    withdrawals: withdrawals.sort((a, b) => b.createdAt.localeCompare(a.createdAt) || a.id.localeCompare(b.id)).slice(offset, offset + 20),
    withdrawalTotal: withdrawals.length,
  };
}
