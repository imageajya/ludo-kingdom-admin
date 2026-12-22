// @vitest-environment node
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";
const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
describe.skipIf(!url || !key)("Match result rules with private proof fixtures", () => {
  const db = createClient<Database>(url ?? "http://localhost", key ?? "not-configured", {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const users: string[] = [];
  let betId: string;
  const paths: string[] = [];
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=",
    "base64",
  );
  async function checked<T>(result: { data: T; error: { message: string } | null }) {
    if (result.error) throw new Error(result.error.message);
    return result.data!;
  }
  beforeAll(async () => {
    for (let i = 0; i < 2; i++) {
      const created = await db.auth.admin.createUser({
        email: `match-proof-${randomUUID()}@example.com`,
        email_confirm: true,
      });
      if (created.error || !created.data.user) throw new Error("Could not create test player");
      users.push(created.data.user.id);
    }
  });
  beforeEach(async () => {
    for (const id of users)
      await checked(await db.from("wallets").update({ coins: 500 }).eq("user_id", id));
    betId = await checked(
      await db.rpc("create_typed_challenge", {
        _user: users[0]!,
        _amount: 50,
        _room_code: "123456",
        _game_type: "Classic Ludo Full",
      }),
    );
    await checked(await db.rpc("accept_challenge", { _user: users[1]!, _challenge: betId }));
  });
  afterEach(async () => {
    if (paths.length) {
      await checked(await db.storage.from("match-proofs").remove(paths));
      paths.length = 0;
    }
    if (betId) {
      await checked(await db.from("coin_transactions").delete().eq("challenge_id", betId));
      await checked(await db.from("challenge_room_codes").delete().eq("challenge_id", betId));
      await checked(await db.from("challenges").delete().eq("id", betId));
    }
  });
  afterAll(async () => {
    for (const id of users) {
      await checked(await db.from("coin_transactions").delete().eq("user_id", id));
      await checked(await db.from("wallets").delete().eq("user_id", id));
      await checked(await db.from("user_roles").delete().eq("user_id", id));
      await checked(await db.from("profiles").delete().eq("id", id));
      const result = await db.auth.admin.deleteUser(id);
      if (result.error) throw result.error;
    }
  });
  async function proof(user: string) {
    const path = `${user}/${betId}/${randomUUID()}.png`;
    await checked(
      await db.storage.from("match-proofs").upload(path, png, { contentType: "image/png" }),
    );
    paths.push(path);
    return path;
  }
  const report = (user: string, claim: "won" | "lost" | "cancel", path: string | null = null) =>
    db.rpc("submit_result_with_proof", {
      _user: user,
      _challenge: betId,
      _claim: claim,
      _proof: path as unknown as string,
    });
  const state = async () =>
    checked(
      await db
        .from("challenges")
        .select("status,winner_id,creator_claim,opponent_claim,creator_proof")
        .eq("id", betId)
        .single(),
    );
  it("blocks I won without uploaded proof and the legacy result path cannot bypass it", async () => {
    expect((await report(users[0]!, "won")).error?.message).toContain("screenshot");
    const old = await db.rpc("submit_result", {
      _user: users[0]!,
      _challenge: betId,
      _claim: "won",
    });
    expect(old.error?.message).toContain("screenshot");
    expect((await state()).creator_claim).toBeNull();
  });
  it("keeps coins held for a lone I lost report", async () => {
    await checked(await report(users[1]!, "lost"));
    expect((await db.rpc("settle_challenge", { _challenge: betId, _winner: users[0]!, _by: users[1]! })).error?.message).toContain("Verified reports");
    expect((await db.rpc("settle_challenge", { _challenge: betId, _winner: users[0]!, _by: null as unknown as string })).error?.message).toContain("Verified reports");
    expect((await state()).status).toBe("matched");
    const wallet = await checked(
      await db.from("wallets").select("coins").eq("user_id", users[0]!).single(),
    );
    expect(wallet.coins).toBe(450);
  });
  it("pays the screenshot winner automatically when the opponent reports I lost", async () => {
    await checked(await report(users[0]!, "won", await proof(users[0]!)));
    await checked(await report(users[1]!, "lost"));
    expect((await state()).status).toBe("completed");
    expect((await state()).winner_id).toBe(users[0]);
    const settings = await checked(
      await db.from("app_settings").select("house_cut_percent").single(),
    );
    const wallet = await checked(
      await db.from("wallets").select("coins").eq("user_id", users[0]!).single(),
    );
    expect(wallet.coins).toBe(450 + 100 - Math.floor(settings.house_cut_percent));
    expect((await report(users[0]!, "won", paths[0]!)).error).not.toBeNull();
  });
  it("also pays when the loss report arrives before the screenshot win", async () => {
    await checked(await report(users[0]!, "lost"));
    await checked(await report(users[1]!, "won", await proof(users[1]!)));
    expect((await state()).winner_id).toBe(users[1]);
    expect((await state()).status).toBe("completed");
  });
  it("sends two screenshot win reports to manual review", async () => {
    await checked(await report(users[0]!, "won", await proof(users[0]!)));
    await checked(await report(users[1]!, "won", await proof(users[1]!)));
    expect((await state()).status).toBe("disputed");
    expect((await state()).winner_id).toBeNull();
  });
  it("never refunds an accepted cancellation automatically, even when both cancel", async () => {
    await checked(await report(users[0]!, "cancel"));
    expect((await state()).status).toBe("disputed");
    await checked(await report(users[1]!, "cancel"));
    expect((await state()).status).toBe("disputed");
    const wallet = await checked(
      await db.from("wallets").select("coins").eq("user_id", users[0]!).single(),
    );
    expect(wallet.coins).toBe(450);
  });
  it("rejects another player's proof and repeat claim changes", async () => {
    expect((await report(users[0]!, "won", await proof(users[1]!))).error).not.toBeNull();
    await checked(await report(users[0]!, "lost"));
    expect((await report(users[0]!, "cancel")).error?.message).toContain("already");
  });
  it("recent feed has In progress matches but no private claim, room code or proof fields", async () => {
    const rows = await checked(await db.rpc("recent_challenges"));
    const row = rows.find((r) => r.id === betId);
    expect(row?.status).toBe("matched");
    expect(row).not.toHaveProperty("creator_proof");
    expect(row).not.toHaveProperty("room_code");
    expect(row).not.toHaveProperty("creator_claim");
  });
});
