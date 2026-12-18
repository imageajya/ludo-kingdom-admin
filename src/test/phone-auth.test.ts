import { beforeEach, describe, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => ({ signInWithOtp: vi.fn(), verifyOtp: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth } }));
import { normalizePhone, registrationName, sendPhoneOtp, verifyPhoneOtp } from "@/lib/phone-auth";

beforeEach(() => vi.resetAllMocks());
describe("Phone registration and OTP login", () => {
  it("normalizes Indian and international numbers, rejecting invalid numbers", () => {
    expect(normalizePhone("98765 43210")).toBe("+919876543210");
    expect(normalizePhone("+44 7700 900123")).toBe("+447700900123");
    expect(() => normalizePhone("1234")).toThrow();
  });
  it("requires a non-empty registration name", () => {
    expect(registrationName("  Ravi   Kumar ")).toBe("Ravi Kumar");
    expect(() => registrationName("   ")).toThrow();
  });
  it("registers using only phone and name metadata", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null });
    await sendPhoneOtp("9876543210", "Ravi");
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ phone: "+919876543210", options: { channel: "sms", shouldCreateUser: true, data: { full_name: "Ravi" } } });
  });
  it("does not create an account from the login form", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: null });
    await sendPhoneOtp("9876543210");
    expect(auth.signInWithOtp).toHaveBeenCalledWith({ phone: "+919876543210", options: { channel: "sms", shouldCreateUser: false } });
  });
  it("does not report OTP delivery when the service fails", async () => {
    auth.signInWithOtp.mockResolvedValue({ error: { code: "sms_send_failed" } });
    await expect(sendPhoneOtp("9876543210")).rejects.toThrow("SMS OTP abhi available nahi");
  });
  it("requires a verified session before login succeeds", async () => {
    auth.verifyOtp.mockResolvedValue({ data: { session: null, user: null }, error: null });
    await expect(verifyPhoneOtp("9876543210", "123456")).rejects.toThrow();
    auth.verifyOtp.mockResolvedValue({ data: { session: { access_token: "test-only" }, user: { id: "test-user" } }, error: null });
    await expect(verifyPhoneOtp("9876543210", "123456")).resolves.toBeUndefined();
    expect(auth.verifyOtp).toHaveBeenLastCalledWith({ phone: "+919876543210", token: "123456", type: "sms" });
  });
  it("rejects invalid OTP without calling verification", async () => {
    await expect(verifyPhoneOtp("9876543210", "abc")).rejects.toThrow();
    expect(auth.verifyOtp).not.toHaveBeenCalled();
  });
});