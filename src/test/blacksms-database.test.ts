// @vitest-environment node
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/integrations/supabase/types";
const url = process.env["SUPABASE_URL"];
const key = process.env["SUPABASE_SERVICE_ROLE_KEY"];
describe.skipIf(!url || !key)("BlackSMS atomic database rules (synthetic fixtures, no SMS)", () => {
  let owner: string; let phone: string; let ip: string;
  const db = createClient<Database>(url ?? "http://localhost", key ?? "not-configured", { auth: { persistSession: false, autoRefreshToken: false } });
  const digest = "a".repeat(64); const wrong = "b".repeat(64);
  const subject = () => randomUUID().replace(/-/g, "").repeat(2);
  beforeEach(() => { owner = randomUUID(); phone = subject(); ip = subject(); });
  afterEach(async () => {
    const { error } = await db.from("blacksms_otp_challenges").delete().eq("owner_id", owner);
    if (error) throw new Error("Could not clean up OTP test fixtures.");
  });
  async function reserve(p = phone, address = ip) {
    const id = randomUUID();
    const result = await db.rpc("blacksms_reserve_otp", { _id: id, _owner: owner, _phone: p, _ip: address, _digest: digest });
    if (result.error) throw new Error("OTP reservation test failed.");
    return { id, value: result.data as { ok: boolean; retryAfter?: number } };
  }
  async function verify(id: string, candidate = digest, caller = owner) {
    const result = await db.rpc("blacksms_verify_otp", { _id: id, _owner: caller, _phone: phone, _digest: candidate });
    if (result.error) throw new Error("OTP verification test failed.");
    return (result.data as { verified: boolean }).verified;
  }
  async function sent(id: string) {
    const result = await db.rpc("blacksms_finish_delivery", { _id: id, _owner: owner, _sent: true });
    if (result.error || !result.data) throw new Error("OTP delivery test failed.");
  }
  async function fixtures(count: number, p = phone, address = ip) {
    const result = await db.from("blacksms_otp_challenges").insert(Array.from({ length: count }, (_, index) => ({
      id: randomUUID(), owner_id: owner, phone_digest: p, ip_digest: address, code_digest: digest,
      created_at: new Date(Date.now() - (index + 2) * 61_000).toISOString(),
    })));
    if (result.error) throw new Error("Could not create OTP rule fixtures.");
  }
  it("allows only one concurrent send and applies the 60-second cooldown", async () => {
    const results = await Promise.all([reserve(), reserve()]);
    expect(results.filter((r) => r.value.ok).length).toBe(1);
    const blocked = results.find((r) => !r.value.ok)!;
    expect((blocked.value.retryAfter ?? 0) > 0 && (blocked.value.retryAfter ?? 0) <= 60).toBe(true);
  });
  it("blocks the sixth phone send within one hour", async () => {
    await fixtures(5); expect((await reserve()).value.ok).toBe(false);
  });
  it("blocks the twenty-first address send within one hour", async () => {
    await fixtures(20, subject()); expect((await reserve()).value.ok).toBe(false);
  });
  it("permits new sends after the hourly window", async () => {
    await fixtures(5);
    const old = await db.from("blacksms_otp_challenges").update({ created_at: new Date(Date.now() - 3_700_000).toISOString() }).eq("owner_id", owner);
    if (old.error) throw new Error("Could not age OTP fixtures.");
    expect((await reserve()).value.ok).toBe(true);
  });
  it("rejects codes until delivery is confirmed and protects challenge ownership", async () => {
    const { id } = await reserve(); expect(await verify(id)).toBe(false);
    await sent(id); expect(await verify(id, digest, randomUUID())).toBe(false); expect(await verify(id)).toBe(true);
  });
  it("expires a code after five minutes", async () => {
    const { id } = await reserve(); await sent(id);
    const expired = await db.from("blacksms_otp_challenges").update({ expires_at: new Date(Date.now() - 1_000).toISOString() }).eq("id", id);
    if (expired.error) throw new Error("Could not expire OTP fixture.");
    expect(await verify(id)).toBe(false);
  });
  it("locks the code after five incorrect guesses", async () => {
    const { id } = await reserve(); await sent(id);
    for (let index = 0; index < 5; index++) expect(await verify(id, wrong)).toBe(false);
    expect(await verify(id)).toBe(false);
  });
  it("allows a correct fifth guess but consumes it once under concurrent verification", async () => {
    const { id } = await reserve(); await sent(id);
    for (let index = 0; index < 4; index++) expect(await verify(id, wrong)).toBe(false);
    const outcomes = await Promise.all([verify(id), verify(id)]);
    expect(outcomes.filter(Boolean).length).toBe(1); expect(await verify(id)).toBe(false);
  });
  it("invalidates the old code when a replacement send is reserved", async () => {
    const first = await reserve(); await sent(first.id);
    const aged = await db.from("blacksms_otp_challenges").update({ created_at: new Date(Date.now() - 61_000).toISOString() }).eq("id", first.id);
    if (aged.error) throw new Error("Could not age OTP fixture.");
    const second = await reserve(); await sent(second.id);
    expect(await verify(first.id)).toBe(false); expect(await verify(second.id)).toBe(true);
  });
});
