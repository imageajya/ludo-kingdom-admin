import { z } from "zod";

// Server-only primitives. No browser imports; sessions are issued only in phone-login.server.ts.
export const OTP_LIFETIME_MS = 5 * 60 * 1000;
const phoneSchema = z.string().trim().max(32).transform((value) => value.replace(/[\s()-]/g, ""))
  .transform((value) => value.startsWith("+91") ? value.slice(3) : value)
  .pipe(z.string().regex(/^[6-9]\d{9}$/, "BlackSMS requires a valid Indian mobile number."));
const codeSchema = z.string().regex(/^\d{6}$/);
const idSchema = z.string().uuid();

export function blackSmsPhone(input: string): string {
  return phoneSchema.parse(input);
}

/** Rejection sampling avoids modulo bias; all one million six-digit codes are possible. */
export function generateOtp(): string {
  const random = new Uint32Array(1);
  const ceiling = Math.floor(2 ** 32 / 1_000_000) * 1_000_000;
  do { crypto.getRandomValues(random); } while (random[0]! >= ceiling);
  return String(random[0]! % 1_000_000).padStart(6, "0");
}

async function mac(secret: string, content: string): Promise<string> {
  if (!secret) throw new Error("OTP security configuration is missing.");
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(content)));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Store only this keyed digest. Binding prevents moving a code to another challenge/phone. */
export async function otpDigest(secret: string, id: string, phone: string, code: string): Promise<string> {
  return mac(secret, JSON.stringify(["blacksms-otp-v1", idSchema.parse(id), blackSmsPhone(phone), codeSchema.parse(code)]));
}

/** Keep phones and client addresses out of rate-limit storage when it is enabled. */
export async function otpSubjectDigest(secret: string, kind: "phone" | "ip", value: string): Promise<string> {
  return mac(secret, JSON.stringify(["blacksms-subject-v1", kind, value]));
}

export function equalOtpDigests(a: string, b: string): boolean {
  if (!/^[a-f0-9]{64}$/.test(a) || !/^[a-f0-9]{64}$/.test(b)) return false;
  let difference = 0;
  for (let index = 0; index < 64; index++) difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return difference === 0;
}

export interface StoredOtp {
  id: string;
  phone: string;
  digest: string;
  expiresAt: number;
  consumedAt: number | null;
  delivery: "pending" | "sent" | "failed";
}

/** Must be used inside an atomic locked update, not a separate read then write. */
export async function matchesLiveOtp(secret: string, row: StoredOtp, code: string, now: number): Promise<boolean> {
  if (row.delivery !== "sent" || row.consumedAt !== null || row.expiresAt <= now || !/^\d{6}$/.test(code)) return false;
  return equalOtpDigests(row.digest, await otpDigest(secret, row.id, row.phone, code));
}

export interface BlackSmsConfig { apiKey: string; senderId: string; route?: number }

/** Never log response bodies: a provider may echo a phone, OTP or credential. */
export async function sendBlackSms(config: BlackSmsConfig, phone: string, code: string,
  request: typeof fetch = fetch): Promise<void> {
  const numbers = blackSmsPhone(phone);
  const otp = codeSchema.parse(code);
  const route = config.route ?? 1;
  if (!config.apiKey || !/^[A-Za-z0-9_-]{1,64}$/.test(config.senderId) || !Number.isInteger(route) || route < 1 || route > 9) {
    throw new Error("BlackSMS is not configured.");
  }
  let response: Response;
  try {
    response = await request("https://blacksms.in/sms", {
      method: "POST",
      headers: { Authorization: config.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify({ sender_id: config.senderId, variables_values: otp, numbers, route }),
      signal: AbortSignal.timeout(10_000),
      // The published server only supports "follow" and "manual"; "error" makes every send throw there.
      redirect: "manual",
    });
  } catch {
    throw new Error("SMS delivery could not be confirmed. Please try again later.");
  }
  if (!response.ok) throw new Error("BlackSMS rejected the SMS request. Please try again later.");
  let body: unknown;
  try { body = await response.json(); } catch { throw new Error("SMS delivery could not be confirmed."); }
  const parsed = z.object({ status: z.literal(1) }).safeParse(body);
  if (!parsed.success) throw new Error("BlackSMS did not accept the SMS request.");
}