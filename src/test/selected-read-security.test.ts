// @vitest-environment node
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";

const url = process.env["SUPABASE_URL"];
const adminKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
const publicKey = process.env["SUPABASE_PUBLISHABLE_KEY"];

describe.skipIf(!url || !adminKey || !publicKey)("Selected read-policy security rules", () => {
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const privileged = createClient<Database>(url!, adminKey!, options);
  const anonymous = createClient<Database>(url!, publicKey!, options);
  const ids: string[] = [];
  const clients: SupabaseClient<Database>[] = [];
  const gameId = randomUUID();
  const matchedId = randomUUID();
  const openId = randomUUID();
  const receiptOrder = `security-test-${randomUUID()}`;

  function checked<T>(result: { data: T; error: { message: string } | null }): NonNullable<T> {
    if (result.error) throw new Error(result.error.message);
    if (result.data === null || result.data === undefined) throw new Error("Missing test data");
    return result.data;
  }
  const owner = () => clients[0]!;
  const participant = () => clients[1]!;
  const outsider = () => clients[2]!;
  const admin = () => clients[3]!;

  beforeAll(async () => {
    for (let i = 0; i < 4; i++) {
      const email = `read-policy-${randomUUID()}@example.com`;
      const created = await privileged.auth.admin.createUser({
        email,
        email_confirm: true,
        user_metadata: { full_name: `Read policy player ${i}` },
      });
      if (created.error || !created.data.user)
        throw new Error("Could not create security test user");
      ids.push(created.data.user.id);
      const link = await privileged.auth.admin.generateLink({ type: "magiclink", email });
      if (link.error || !link.data.properties)
        throw new Error("Could not sign in security test user");
      const client = createClient<Database>(url!, publicKey!, options);
      checked(
        await client.auth.verifyOtp({
          type: "magiclink",
          token_hash: link.data.properties.hashed_token,
        }),
      );
      clients.push(client);
    }
    const role = await privileged.from("user_roles").insert({ user_id: ids[3]!, role: "admin" });
    if (role.error) throw role.error;
    checked(
      await privileged
        .from("profiles")
        .update({ games_played: 2, games_won: 1 })
        .eq("id", ids[0]!)
        .select("id"),
    );
    checked(
      await privileged
        .from("games")
        .insert({ id: gameId, code: randomUUID(), host_id: ids[0]!, max_players: 2 })
        .select("id"),
    );
    checked(
      await privileged
        .from("game_players")
        .insert([
          { game_id: gameId, user_id: ids[0]! },
          { game_id: gameId, user_id: ids[1]! },
        ])
        .select("game_id"),
    );
    checked(
      await privileged
        .from("challenges")
        .insert([
          {
            id: matchedId,
            creator_id: ids[0]!,
            opponent_id: ids[1]!,
            amount: 50,
            status: "matched",
            game_type: "Ludo Quick Game",
          },
          {
            id: openId,
            creator_id: ids[0]!,
            amount: 50,
            status: "open",
            game_type: "Ludo Quick Game",
          },
        ])
        .select("id"),
    );
  }, 60000);

  afterAll(async () => {
    const receipts = await privileged.from("verified_payment_receipts").delete().eq("order_id", receiptOrder);
    if (receipts.error) throw receipts.error;
    const challenges = await privileged.from("challenges").delete().in("id", [matchedId, openId]);
    if (challenges.error) throw challenges.error;
    const games = await privileged.from("games").delete().eq("id", gameId);
    if (games.error) throw games.error;
    for (const id of ids) {
      const transactions = await privileged.from("coin_transactions").delete().eq("user_id", id);
      if (transactions.error) throw transactions.error;
      const deleted = await privileged.auth.admin.deleteUser(id);
      if (deleted.error) throw deleted.error;
    }
  }, 60000);

  it("profiles expose only self to players, including when the caller is a match participant", async () => {
    for (const [index, client] of [owner(), participant(), outsider()].entries()) {
      const rows = checked(
        await client.from("profiles").select("id,is_blocked,created_at").in("id", ids),
      );
      expect(rows.map((r) => r.id)).toEqual([ids[index]]);
    }
    expect(checked(await admin().from("profiles").select("id").in("id", ids))).toHaveLength(4);
  });

  it("does not let players probe another user's role but preserves self and admin checks", async () => {
    expect(checked(await outsider().rpc("has_role", { _user_id: ids[3]!, _role: "admin" }))).toBe(false);
    expect(checked(await admin().rpc("has_role", { _user_id: ids[3]!, _role: "admin" }))).toBe(true);
    expect(checked(await outsider().rpc("has_role", { _user_id: ids[2]!, _role: "user" }))).toBe(true);
    expect(checked(await admin().rpc("has_role", { _user_id: ids[2]!, _role: "user" }))).toBe(true);
    expect((await anonymous.rpc("has_role", { _user_id: ids[3]!, _role: "admin" })).error).not.toBeNull();
  });

  it("credits a verified payment once, even for simultaneous callbacks", async () => {
    const before = checked(await privileged.from("wallets").select("coins").eq("user_id", ids[0]!).single()).coins;
    const args = { _order_id: receiptOrder, _user: ids[0]!, _coins: 10, _utr: "synthetic-receipt" };
    const results = await Promise.all([privileged.rpc("credit_verified_payment", args), privileged.rpc("credit_verified_payment", args)]);
    results.forEach(checked);
    expect(checked(await privileged.from("wallets").select("coins").eq("user_id", ids[0]!).single()).coins).toBe(before + 10);
    expect((await owner().rpc("credit_verified_payment", args)).error).not.toBeNull();
    expect((await anonymous.rpc("credit_verified_payment", args)).error).not.toBeNull();
    expect((await privileged.rpc("credit_verified_payment", { ...args, _user: ids[1]! })).error).not.toBeNull();
  });

  it("allows renaming but prevents players from editing match totals, coins or suspension", async () => {
    expect(checked(await owner().from("profiles").update({ display_name: "Read policy player 0" }).eq("id", ids[0]!).select("id"))).toEqual([{ id: ids[0]! }]);
    for (const values of [{ games_won: 1000 }, { games_played: 1000 }, { coins: 1000 }, { is_blocked: true }]) {
      expect((await owner().from("profiles").update(values).eq("id", ids[0]!)).error).not.toBeNull();
    }
  });

  it("revokes blocked admins' role checks and private dashboard access in their existing session", async () => {
    checked(await privileged.from("profiles").update({ is_blocked: true }).eq("id", ids[3]!).select("id"));
    try {
      expect(checked(await admin().rpc("has_role", { _user_id: ids[3]!, _role: "admin" }))).toBe(false);
      expect((await admin().rpc("admin_stats")).error).not.toBeNull();
      expect(checked(await admin().from("profiles").select("id").eq("id", ids[0]!))).toEqual([]);
    } finally {
      checked(await privileged.from("profiles").update({ is_blocked: false }).eq("id", ids[3]!).select("id"));
    }
  });

  it("referral payouts require the completed winner and credit only once", async () => {
    const args = { _challenge: matchedId, _winner: ids[0]!, _referrer: ids[2]!, _by: ids[3]! };
    expect((await privileged.rpc("credit_match_referral", args)).error).not.toBeNull();
    checked(await privileged.from("challenges").update({ amount: 100, status: "completed", winner_id: ids[0]! }).eq("id", matchedId).select("id"));
    try {
      expect((await privileged.rpc("credit_match_referral", { ...args, _winner: ids[1]! })).error).not.toBeNull();
      expect((await owner().rpc("credit_match_referral", args)).error).not.toBeNull();
      const before = checked(await privileged.from("wallets").select("coins").eq("user_id", ids[2]!).single()).coins;
      const results = await Promise.all([privileged.rpc("credit_match_referral", args), privileged.rpc("credit_match_referral", args)]);
      expect(results.map(checked).sort()).toEqual([false, true]);
      expect(checked(await privileged.from("wallets").select("coins").eq("user_id", ids[2]!).single()).coins).toBe(before + 1);
    } finally {
      checked(await privileged.from("challenges").update({ amount: 50, status: "matched", winner_id: null }).eq("id", matchedId).select("id"));
    }
  });

  it("legacy games are hidden from outsiders but visible to hosts, participants and admins", async () => {
    expect(checked(await outsider().from("games").select("*").eq("id", gameId))).toEqual([]);
    for (const client of [owner(), participant(), admin()]) {
      expect(checked(await client.from("games").select("id").eq("id", gameId))).toEqual([
        { id: gameId },
      ]);
    }
  });

  it("legacy seats are hidden from outsiders without recursion and visible to the game's participants", async () => {
    expect(
      checked(await outsider().from("game_players").select("*").eq("game_id", gameId)),
    ).toEqual([]);
    for (const client of [owner(), participant(), admin()]) {
      expect(
        checked(await client.from("game_players").select("user_id").eq("game_id", gameId)),
      ).toHaveLength(2);
    }
  });

  it("players cannot read full settings but receive only the five screen settings; admins retain full access", async () => {
    expect(checked(await outsider().from("app_settings").select("*"))).toEqual([]);
    const settings = checked(await outsider().rpc("player_settings"));
    expect(settings).toHaveLength(1);
    expect(Object.keys(settings[0]!).sort()).toEqual([
      "admin_whatsapp",
      "announcement",
      "house_cut_percent",
      "min_bet",
      "signup_bonus",
    ]);
    expect(
      checked(await admin().from("app_settings").select("id,entry_fees,updated_at")),
    ).toHaveLength(1);
  });

  it("challenge display names remain readable for open challenges but private matches stay scoped", async () => {
    const outside = checked(
      await outsider().rpc("challenge_player_names", { _challenge_ids: [matchedId, openId] }),
    );
    expect(outside.map((r) => r.challenge_id)).toEqual([openId]);
    expect(outside[0]?.creator_name).toBe("Read policy player 0");
    for (const client of [owner(), participant(), admin()]) {
      const rows = checked(
        await client.rpc("challenge_player_names", { _challenge_ids: [matchedId] }),
      );
      expect(rows[0]?.opponent_name).toBe("Read policy player 1");
      expect(Object.keys(rows[0]!).sort()).toEqual([
        "challenge_id",
        "creator_name",
        "opponent_name",
      ]);
    }
  });

  it("rankings preserve names and match statistics without exposing full profiles", async () => {
    const rows = checked(await outsider().rpc("player_rankings"));
    expect(rows.length).toBeLessThanOrEqual(50);
    const row = rows.find((r) => r.id === ids[0]);
    expect(row?.display_name).toBe("Read policy player 0");
    expect(Object.keys(row!).sort()).toEqual(["display_name", "games_played", "games_won", "id"]);
  });

  it("anonymous callers cannot use the new signed-in read functions", async () => {
    for (const fn of ["player_settings", "player_rankings", "my_legacy_game_ids"] as const) {
      expect((await anonymous.rpc(fn)).error).not.toBeNull();
    }
    expect(
      (await anonymous.rpc("challenge_player_names", { _challenge_ids: [openId] })).error,
    ).not.toBeNull();
  });

  it("new read functions cannot be used to enumerate arbitrary private match names", async () => {
    expect(
      checked(
        await outsider().rpc("challenge_player_names", {
          _challenge_ids: [matchedId, randomUUID()],
        }),
      ),
    ).toEqual([]);
    expect(
      (
        await outsider().rpc("challenge_player_names", {
          _challenge_ids: Array.from({ length: 51 }, () => openId),
        })
      ).error,
    ).not.toBeNull();
  });
});
