// @vitest-environment node
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { beforeAll, afterAll, describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";
import type { PlayerReport } from "@/lib/admin-player";
const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
const publicKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
describe.skipIf(!url || !key || !publicKey)("Private admin player report", () => {
  const privileged = createClient<Database>(url!, key!, { auth: { persistSession: false, autoRefreshToken: false } });
  const anonymous = createClient<Database>(url!, publicKey!, { auth: { persistSession: false, autoRefreshToken: false } });
  const ids: string[] = [];
  const matches: string[] = [];
  beforeAll(async () => {
    for (let i = 0; i < 2; i++) {
      const created = await privileged.auth.admin.createUser({ email: `player-report-${randomUUID()}@example.com`, email_confirm: true, user_metadata: { full_name: `Report fixture ${i}` } });
      if (created.error || !created.data.user) throw created.error ?? new Error("Missing user");
      ids.push(created.data.user.id);
    }
    const role = await privileged.from("user_roles").insert({ user_id: ids[1]!, role: "admin" });
    if (role.error) throw role.error;
    for (let i = 0; i < 23; i++) {
      const id = randomUUID();
      matches.push(id);
      const row = await privileged.from("challenges").insert({ id, creator_id: ids[0]!, opponent_id: ids[1]!, amount: 50, status: i < 2 ? "completed" : "disputed", winner_id: i === 0 ? ids[0]! : i === 1 ? ids[1]! : null });
      if (row.error) throw row.error;
    }
    const ledger = await privileged.from("coin_transactions").insert([
      { user_id: ids[0]!, amount: 95, balance_after: 95, reason: "bet_win", challenge_id: matches[0]! },
      { user_id: ids[0]!, amount: -50, balance_after: 45, reason: "bet_entry", challenge_id: matches[1]! },
    ]);
    if (ledger.error) throw ledger.error;
  }, 60000);
  afterAll(async () => {
    for (const id of ids) {
      const logs = await privileged.from("admin_player_view_logs").delete().eq("player_id", id);
      if (logs.error) throw logs.error;
      const ledger = await privileged.from("coin_transactions").delete().eq("user_id", id);
      if (ledger.error) throw ledger.error;
    }
    if (matches.length) {
      const removed = await privileged.from("challenges").delete().in("id", matches);
      if (removed.error) throw removed.error;
    }
    for (const id of ids) {
      const removed = await privileged.auth.admin.deleteUser(id);
      if (removed.error) throw removed.error;
    }
  }, 60000);
  async function report(page = 1, outcome = "all", view = false) {
    const result = await privileged.rpc("admin_player_report", { _by: ids[1]!, _player: ids[0]!, _page: page, _outcome: outcome, _view: view });
    if (result.error) throw result.error;
    return result.data as unknown as PlayerReport;
  }
  it("calculates lifetime totals and excludes disputes from losses", async () => {
    const result = await report();
    expect(result.totals).toEqual({ credits: 95, debits: 50, transactions: 2 });
    expect(result.matches).toEqual({ total: 23, won: 1, lost: 1, disputed: 21, active: 0, cancelled: 0 });
    expect(result.history).toHaveLength(20);
  });
  it("keeps later-page totals and returns all remaining matches", async () => {
    const result = await report(2);
    expect(result.history).toHaveLength(3);
    expect(result.matchTotal).toBe(23);
    expect(result.totals?.credits).toBe(95);
  });
  it("filters actual wins and losses with match-linked net coins", async () => {
    const won = await report(1, "won");
    expect(won.history.map((r) => r.id)).toEqual([matches[0]]);
    expect(won.history[0]?.net_coins).toBe(95);
    const lost = await report(1, "lost");
    expect(lost.history.map((r) => r.id)).toEqual([matches[1]]);
    expect(lost.history[0]?.net_coins).toBe(-50);
  });
  it("rejects an unprivileged caller and anonymous RPC access", async () => {
    const invalid = await privileged.rpc("admin_player_report", { _by: ids[0]!, _player: ids[1]! });
    expect(invalid.error).not.toBeNull();
    const anon = await anonymous.rpc("admin_player_report", { _by: ids[1]!, _player: ids[0]! });
    expect(anon.error).not.toBeNull();
  });
  it("logs the admin view without changing the player's wallet", async () => {
    const before = await report();
    await report(1, "all", true);
    const logs = await privileged.from("admin_player_view_logs").select("admin_id,player_id").eq("player_id", ids[0]!);
    expect(logs.error).toBeNull();
    expect(logs.data).toEqual([{ admin_id: ids[1], player_id: ids[0] }]);
    expect((await report()).profile.coins).toBe(before.profile.coins);
  });
});
