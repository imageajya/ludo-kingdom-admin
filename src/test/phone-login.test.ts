// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: {} }));
import { completePhoneLogin, phoneLoginEmail, requestLoginOtp, type LoginDeps } from "@/lib/phone-login.server";

const id = "11111111-1111-4111-8111-111111111111";
function deps(over: Partial<LoginDeps> = {}) {
  const base: LoginDeps = {
    findAccount: vi.fn(async () => "user-1"),
    isBlocked: vi.fn(async () => false),
    sendOtp: vi.fn(async () => ({ sent: true as const, challengeId: id, expiresIn: 300 })),
    verifyOtp: vi.fn(async () => true),
    createAccount: vi.fn(async () => "user-new"),
    mintToken: vi.fn(async () => "token-hash"),
  };
  return { ...base, ...over };
}

describe("Backend BlackSMS OTP login (synthetic fixtures, no SMS)", () => {
  it("ties each phone to one account identifier that cannot receive email", () => {
    expect(phoneLoginEmail("+91 98765 43210")).toBe("p919876543210@phone-login.invalid");
    expect(() => phoneLoginEmail("+447700900123")).toThrow();
  });
  it("login does not text a number that has no account", async () => {
    const d = deps({ findAccount: vi.fn(async () => null) });
    expect(await requestLoginOtp("9876543210", false, "ip", d)).toEqual({ sent: false, reason: "not_registered" });
    expect(d.sendOtp).not.toHaveBeenCalled();
  });
  it("registration texts a new number, and login texts a registered one", async () => {
    const fresh = deps({ findAccount: vi.fn(async () => null) });
    expect(await requestLoginOtp("9876543210", true, "ip", fresh)).toEqual({ sent: true, challengeId: id, expiresIn: 300 });
    expect((await requestLoginOtp("9876543210", false, "ip", deps())).sent).toBe(true);
  });
  it("reports the wait when the send limit is reached, and hides provider failures", async () => {
    const limited = deps({ sendOtp: vi.fn(async () => ({ sent: false as const, retryAfter: 42 })) });
    expect(await requestLoginOtp("9876543210", false, "ip", limited)).toEqual({ sent: false, reason: "wait", retryAfter: 42 });
    const broken = deps({ sendOtp: vi.fn(async () => { throw new Error("provider said: key=secret"); }) });
    expect(await requestLoginOtp("9876543210", false, "ip", broken)).toEqual({ sent: false, reason: "unavailable" });
  });
  it("never issues a session for a wrong or expired OTP", async () => {
    const d = deps({ verifyOtp: vi.fn(async () => false) });
    expect(await completePhoneLogin("9876543210", id, "123456", "Ravi", d)).toEqual({ ok: false, reason: "invalid_code" });
    expect(d.createAccount).not.toHaveBeenCalled();
    expect(d.mintToken).not.toHaveBeenCalled();
  });
  it("logs a registered player in after a correct OTP without creating an account", async () => {
    const d = deps();
    expect(await completePhoneLogin("9876543210", id, "123456", undefined, d)).toEqual({ ok: true, tokenHash: "token-hash" });
    expect(d.createAccount).not.toHaveBeenCalled();
    expect(d.mintToken).toHaveBeenCalledWith("9876543210", "user-1");
  });
  it("registration creates the account with the given name only after a correct OTP", async () => {
    const d = deps({ findAccount: vi.fn(async () => null) });
    expect(await completePhoneLogin("9876543210", id, "123456", "Ravi", d)).toEqual({ ok: true, tokenHash: "token-hash" });
    expect(d.createAccount).toHaveBeenCalledWith("9876543210", "Ravi");
    expect(d.mintToken).toHaveBeenCalledWith("9876543210", "user-new");
  });
  it("login never creates an account for an unregistered number", async () => {
    const d = deps({ findAccount: vi.fn(async () => null) });
    expect(await completePhoneLogin("9876543210", id, "123456", undefined, d)).toEqual({ ok: false, reason: "not_registered" });
    expect(d.createAccount).not.toHaveBeenCalled();
  });
  it("a blocked player gets neither an OTP nor a session", async () => {
    const d = deps({ isBlocked: vi.fn(async () => true) });
    expect(await requestLoginOtp("9876543210", false, "ip", d)).toEqual({ sent: false, reason: "blocked" });
    expect(d.sendOtp).not.toHaveBeenCalled();
    expect(await completePhoneLogin("9876543210", id, "123456", undefined, d)).toEqual({ ok: false, reason: "blocked" });
    expect(d.mintToken).not.toHaveBeenCalled();
  });
  it("registration cannot send an OTP to an existing suspended account", async () => {
    const d = deps({ isBlocked: vi.fn(async () => true) });
    expect(await requestLoginOtp("9876543210", true, "ip", d)).toEqual({ sent: false, reason: "blocked" });
    expect(d.sendOtp).not.toHaveBeenCalled();
    expect(d.createAccount).not.toHaveBeenCalled();
  });
  it("resending checks suspension again before sending another OTP", async () => {
    const blocked = vi.fn(async () => false).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    const d = deps({ isBlocked: blocked });
    expect((await requestLoginOtp("9876543210", false, "ip", d)).sent).toBe(true);
    expect(await requestLoginOtp("9876543210", false, "ip", d)).toEqual({ sent: false, reason: "blocked" });
    expect(d.sendOtp).toHaveBeenCalledTimes(1);
  });
  it("does not send an OTP or falsely report suspension when status lookup fails", async () => {
    const d = deps({ isBlocked: vi.fn(async () => { throw new Error("Lookup failed"); }) });
    expect(await requestLoginOtp("9876543210", false, "ip", d)).toEqual({ sent: false, reason: "unavailable" });
    expect(d.sendOtp).not.toHaveBeenCalled();
  });
});
