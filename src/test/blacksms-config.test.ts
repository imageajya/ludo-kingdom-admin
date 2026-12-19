// @vitest-environment node
import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocked = vi.hoisted(() => ({ single: vi.fn(), update: vi.fn(), eq: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {
  from: () => ({ select: () => ({ eq: () => ({ single: mocked.single }) }), update: mocked.update }),
} }));
import { decryptSmsKey, encryptSmsKey, saveSmsSettings, smsSettingsSummary } from "@/lib/blacksms-config.server";
beforeEach(() => {
  vi.stubGlobal("crypto", webcrypto); vi.clearAllMocks();
  mocked.update.mockReturnValue({ eq: mocked.eq }); mocked.eq.mockResolvedValue({ error: null });
});
afterEach(() => vi.unstubAllGlobals());
describe("BlackSMS private admin configuration", () => {
  it("encrypts a key and decrypts it only server-side", async () => {
    const encrypted = await encryptSmsKey("synthetic-test-secret", "synthetic-test-api-key");
    expect(encrypted.includes("synthetic-test-api-key")).toBe(false);
    expect((await decryptSmsKey("synthetic-test-secret", encrypted)) === "synthetic-test-api-key").toBe(true);
    await expect(decryptSmsKey("different-test-secret", encrypted)).rejects.toThrow("could not be loaded");
  });
  it("returns only sender, route and configured status, never stored credentials", async () => {
    mocked.single.mockResolvedValue({ data: { sender_id: "TEST", route: 3, api_key_ciphertext: "synthetic-ciphertext" }, error: null });
    const result = await smsSettingsSummary();
    expect(Object.keys(result).sort()).toEqual(["keyConfigured", "route", "senderId"]); expect(result.keyConfigured).toBe(true);
  });
  it("keeps the saved key when an admin leaves replacement blank", async () => {
    await saveSmsSettings("synthetic-test-secret", { senderId: "TEST", route: 3 });
    expect("api_key_ciphertext" in mocked.update.mock.calls[0]![0]).toBe(false);
  });
  it("stores only ciphertext when an admin replaces the key", async () => {
    await saveSmsSettings("synthetic-test-secret", { senderId: "TEST", route: 3, apiKey: "synthetic-test-api-key" });
    const saved = mocked.update.mock.calls[0]![0] as Record<string, unknown>;
    expect(typeof saved["api_key_ciphertext"] === "string").toBe(true);
    expect(JSON.stringify(saved).includes("synthetic-test-api-key")).toBe(false);
  });
});
