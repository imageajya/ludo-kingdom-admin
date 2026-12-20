import { beforeEach, describe, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => ({ verifyOtp: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
import { finishPhoneLogin, loginOtp, loginProblem, normalizePhone, registrationName } from "@/lib/phone-auth";

beforeEach(() => vi.resetAllMocks());
describe("Phone registration and OTP login form rules", () => {
  it("accepts Indian mobile numbers only, because BlackSMS delivers only to them", () => {
    expect(normalizePhone("98765 43210")).toBe("9876543210");
    expect(normalizePhone("+91 98765 43210")).toBe("9876543210");
    expect(() => normalizePhone("+44 7700 900123")).toThrow();
    expect(() => normalizePhone("1234")).toThrow();
  });
  it("requires a registration name of 2 to 24 characters", () => {
    expect(registrationName("  Ravi   Kumar ")).toBe("Ravi Kumar");
    expect(() => registrationName("   ")).toThrow();
  });
  it("accepts only a six-digit OTP", () => {
    expect(loginOtp(" 012345 ")).toBe("012345");
    expect(() => loginOtp("12345")).toThrow();
    expect(() => loginOtp("abcdef")).toThrow();
  });
  it("tells an unregistered number to register and a rate-limited one how long to wait", () => {
    expect(loginProblem("not_registered")).toContain("Register");
    expect(loginProblem("wait", 42)).toContain("42 second");
    expect(loginProblem("wait", 1800)).toContain("30 minute");
  });
  it("counts as logged in only when a session exists", async () => {
    auth.verifyOtp.mockResolvedValue({ data: { session: null, user: null }, error: null });
    await expect(finishPhoneLogin("hash")).rejects.toThrow();
    auth.verifyOtp.mockResolvedValue({ data: { session: { access_token: "test-only" }, user: { id: "test-user" } }, error: null });
    await expect(finishPhoneLogin("hash")).resolves.toBeUndefined();
    expect(auth.verifyOtp).toHaveBeenLastCalledWith({ token_hash: "hash", type: "email" });
  });
  it("explains suspension and that no OTP will be sent", () => {
    expect(loginProblem("blocked")).toBe("Your account is suspended. Contact the admin for help. No OTP will be sent while your account is suspended.");
  });
});
