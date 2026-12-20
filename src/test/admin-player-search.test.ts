// @vitest-environment node
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";

const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
const publicKey = process.env["SUPABASE_PUBLISHABLE_KEY"];
type Results = { rows: { id: string; phone: string; display_name: string }[]; total: number };

describe.skipIf(!url || !key || !publicKey)("Admin player mobile search", () => {
  const options = { auth: { persistSession: false, autoRefreshToken: false } };
  const privileged = createClient<Database>(url!, key!, options);
  const anonymous = createClient<Database>(url!, publicKey!, options);
  const ids: string[] = [];
  const clients: SupabaseClient<Database>[] = [];
  const name = `Search ${randomUUID().slice(0, 8)}`;
  const phone = `+919${String(Math.floor(Math.random() * 1000000000)).padStart(9, "0")}`;

  beforeAll(async () => {
    for (let i = 0; i < 2; i++) {
      const email = `mobile-search-${randomUUID()}@example.com`;
      const created = await privileged.auth.admin.createUser({
        email, email_confirm: true,
        ...(i === 0 ? { phone, phone_confirm: true } : {}),
        user_metadata: { full_name: `${name} ${i}` },
      });
      if (created.error || !created.data.user) throw created.error ?? new Error("Missing user");
      ids.push(created.data.user.id);
      const link = await privileged.auth.admin.generateLink({ type: "magiclink", email });
      if (link.error || !link.data.properties) throw link.error ?? new Error("Missing login");
      const client = createClient<Database>(url!, publicKey!, options);
      const login = await client.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties.hashed_token });
      if (login.error) throw login.error;
      clients.push(client);
    }
    const role = await privileged.from("user_roles").insert({ user_id: ids[1]!, role: "admin" });
    if (role.error) throw role.error;
  }, 60000);

  afterAll(async () => {
    for (const id of ids) {
      const ledger = await privileged.from("coin_transactions").delete().eq("user_id", id);
      if (ledger.error) throw ledger.error;
      const deleted = await privileged.auth.admin.deleteUser(id);
      if (deleted.error) throw deleted.error;
    }
  }, 60000);

  async function search(term: string, page = 1) {
    const result = await clients[1]!.rpc("admin_search_players", { _search: term, _page: page });
    if (result.error) throw result.error;
    return result.data as unknown as Results;
  }

  it("finds the player by their 10-digit mobile number", async () => {
    const result = await search(phone.slice(-10));
    expect(result.rows.map((r) => r.id)).toEqual([ids[0]]);
    expect(result.rows[0]?.phone).toBe(phone.replace("+", ""));
  });
  it("accepts a formatted number with country code", async () => {
    const result = await search(`+91 ${phone.slice(-10, -5)} ${phone.slice(-5)}`);
    expect(result.rows.map((r) => r.id)).toEqual([ids[0]]);
  });
  it("keeps case-insensitive name search, including accounts without phone numbers", async () => {
    const result = await search(name.toUpperCase());
    expect(result.total).toBe(2);
    expect(result.rows.find((r) => r.id === ids[1])?.phone).toBe("");
  });
  it("retains the exact filtered count on an empty later page", async () => {
    const result = await search(name, 2);
    expect(result.rows).toEqual([]);
    expect(result.total).toBe(2);
  });
  it("does not interpret wildcard characters as access to all players", async () => {
    expect((await search(`%${name}%`)).total).toBe(0);
  });
  it("refuses ordinary players and anonymous callers", async () => {
    for (const client of [clients[0]!, anonymous]) {
      const result = await client.rpc("admin_search_players", { _search: phone, _page: 1 });
      expect(result.error).not.toBeNull();
      expect(result.data).toBeNull();
    }
  });
});