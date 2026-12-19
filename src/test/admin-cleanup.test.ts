// @vitest-environment node
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";

const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
const publicKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
describe.skipIf(!url || !key || !publicKey)("Admin cancelled challenge cleanup", () => {
  it("requires admin access, deletes only cancelled challenges and preserves balances and ledger", async () => {
    const admin = createClient<Database>(url!, key!, { auth: { persistSession: false } });
    const anon = createClient<Database>(url!, publicKey!, { auth: { persistSession: false } });
    const created = await admin.auth.admin.createUser({ email: `cleanup-${randomUUID()}@example.com`, email_confirm: true });
    if (created.error || !created.data.user) throw new Error("Could not create test user");
    const user = created.data.user.id;
    const ids = Array.from({ length: 5 }, () => randomUUID());
    try {
      const denied = await admin.rpc("cleanup_cancelled_challenges", { _by: user });
      expect(denied.error).not.toBeNull();
      expect((await anon.rpc("cleanup_cancelled_challenges", { _by: user })).error).not.toBeNull();
      expect((await admin.from("user_roles").insert({ user_id: user, role: "admin" })).error).toBeNull();
      const balance = await admin.from("profiles").select("coins").eq("id", user).single();
      expect(balance.error).toBeNull();
      const insert = await admin.from("challenges").insert(ids.map((id, i) => ({ id, creator_id: user, amount: 50, game_type: "Ludo Quick Game", status: (["cancelled", "open", "matched", "disputed", "completed"] as const)[i]! })));
      expect(insert.error).toBeNull();
      expect((await admin.from("challenges").select("id").in("id", ids)).data).toHaveLength(5);
      const ledger = await admin.from("coin_transactions").insert({ user_id: user, amount: 50, balance_after: 50, reason: "refund", challenge_id: ids[0]! }).select("id").single();
      expect(ledger.error).toBeNull();
      const cleanup = await admin.rpc("cleanup_cancelled_challenge_batch", { _by: user, _ids: ids });
      expect(cleanup.error).toBeNull();
      expect(cleanup.data).toBe(1);
      expect((await admin.from("challenges").select("id").in("id", ids)).data?.map((r) => r.id).sort()).toEqual(ids.slice(1).sort());
      const kept = await admin.from("coin_transactions").select("amount,balance_after,challenge_id").eq("id", ledger.data!.id).single();
      expect(kept.data).toEqual({ amount: 50, balance_after: 50, challenge_id: null });
      expect((await admin.from("profiles").select("coins").eq("id", user).single()).data).toEqual(balance.data);
    } finally {
      await admin.from("challenges").delete().in("id", ids);
      await admin.from("coin_transactions").delete().eq("user_id", user);
      await admin.auth.admin.deleteUser(user);
    }
  }, 30000);
});