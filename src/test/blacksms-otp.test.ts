import { webcrypto } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { blackSmsPhone, generateOtp, otpDigest, matchesLiveOtp, sendBlackSms, OTP_LIFETIME_MS, type StoredOtp } from "@/lib/blacksms-otp.server";

const id = "00000000-0000-4000-8000-000000000001";
// Synthetic fixtures only, never project credentials or live SMS recipients.
const secret = "unit-test-only-key";
const phone = "9000000000";
const code = "012345";
const config = { apiKey: "unit-test-only-api-key", senderId: "TEST" };
beforeEach(() => vi.stubGlobal("crypto", webcrypto));
afterEach(() => vi.unstubAllGlobals());

describe("BlackSMS server-only OTP primitives", () => {
  it("accepts Indian numbers and rejects unsupported countries", () => {
    expect(blackSmsPhone("+91 90000 00000")).toBe(phone);
    expect(() => blackSmsPhone("+447700900123")).toThrow();
    expect(() => blackSmsPhone("1234")).toThrow();
  });
  it("generates six-digit codes without discarding leading zeroes", () => {
    for (let n = 0; n < 20; n++) expect(/^\d{6}$/.test(generateOtp())).toBe(true);
  });
  it("binds the digest to both challenge and recipient", async () => {
    const original = await otpDigest(secret, id, phone, code);
    expect(original === await otpDigest(secret, "00000000-0000-4000-8000-000000000002", phone, code)).toBe(false);
    expect(original === await otpDigest(secret, id, "9000000001", code)).toBe(false);
  });
  it("accepts only the correct live code", async () => {
    const now = 1_000_000;
    const row: StoredOtp = { id, phone, digest: await otpDigest(secret, id, phone, code), expiresAt: now + OTP_LIFETIME_MS, consumedAt: null, delivery: "sent" };
    expect(await matchesLiveOtp(secret, row, code, now)).toBe(true);
    expect(await matchesLiveOtp(secret, row, "999999", now)).toBe(false);
    expect(await matchesLiveOtp(secret, row, "bad", now)).toBe(false);
  });
  it("rejects expiry at five minutes, reuse, and unconfirmed delivery", async () => {
    const row: StoredOtp = { id, phone, digest: await otpDigest(secret, id, phone, code), expiresAt: OTP_LIFETIME_MS, consumedAt: null, delivery: "sent" };
    expect(await matchesLiveOtp(secret, row, code, OTP_LIFETIME_MS)).toBe(false);
    expect(await matchesLiveOtp(secret, { ...row, consumedAt: 1 }, code, 2)).toBe(false);
    expect(await matchesLiveOtp(secret, { ...row, delivery: "pending" }, code, 2)).toBe(false);
    expect(await matchesLiveOtp(secret, { ...row, delivery: "failed" }, code, 2)).toBe(false);
  });
  it("sends the documented request only from the server", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"status":1,"message":"OTP Sent"}'));
    await sendBlackSms(config, phone, code, request);
    const [url, options] = request.mock.calls[0]!;
    // Compare booleans so failures never print credential or OTP-bearing request bodies.
    expect(url === "https://blacksms.in/sms").toBe(true);
    expect(options?.method === "POST").toBe(true);
    expect(new Headers(options?.headers).get("Authorization") === config.apiKey).toBe(true);
    expect(options?.body === JSON.stringify({ sender_id: "TEST", variables_values: code, numbers: phone, route: 1 })).toBe(true);
    expect(options?.redirect === "manual").toBe(true);
  });
  it("does not treat provider rejection as delivery", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"status":0,"message":"Rejected"}'));
    await expect(sendBlackSms(config, phone, code, request)).rejects.toThrow("did not accept");
  });
  it("uses the admin-selected route and rejects out-of-range routes", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response('{"status":1}'));
    await sendBlackSms({ ...config, route: 9 }, phone, code, request);
    expect(JSON.parse(String(request.mock.calls[0]![1]?.body))["route"] === 9).toBe(true);
    request.mockClear();
    await expect(sendBlackSms({ ...config, route: 10 }, phone, code, request)).rejects.toThrow("not configured");
    expect(request).not.toHaveBeenCalled();
  });
  it("does not expose provider error bodies or network errors", async () => {
    const request = vi.fn<typeof fetch>().mockResolvedValue(new Response("provider-private-data", { status: 401 }));
    await expect(sendBlackSms(config, phone, code, request)).rejects.toThrow("rejected the SMS request");
    request.mockRejectedValue(new Error("provider-private-data"));
    await expect(sendBlackSms(config, phone, code, request)).rejects.toThrow("could not be confirmed");
  });
  it("never contacts BlackSMS for invalid inputs or missing configuration", async () => {
    const request = vi.fn<typeof fetch>();
    await expect(sendBlackSms(config, "+447700900123", code, request)).rejects.toThrow();
    await expect(sendBlackSms(config, phone, "not-a-code", request)).rejects.toThrow();
    await expect(sendBlackSms({ ...config, apiKey: "" }, phone, code, request)).rejects.toThrow();
    expect(request).not.toHaveBeenCalled();
  });
});