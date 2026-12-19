import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { z } from "zod";
import { activeSmsConfig } from "./blacksms-config.server";
import { blackSmsPhone, generateOtp, otpDigest, otpSubjectDigest, sendBlackSms } from "./blacksms-otp.server";

const reservationSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), expiresIn: z.number() }),
  z.object({ ok: z.literal(false), retryAfter: z.number() }),
]);

export async function requestBlackSmsOtp(ownerId: string, phoneInput: string, address: string) {
  const phone = blackSmsPhone(phoneInput);
  const secret = process.env["BLACKSMS_OTP_HMAC_SECRET"] ?? "";
  const config = await activeSmsConfig(process.env["BLACKSMS_CONFIG_ENCRYPTION_SECRET"] ?? "");
  const id = crypto.randomUUID();
  const code = generateOtp();
  const [phoneDigest, ipDigest, codeDigest] = await Promise.all([
    otpSubjectDigest(secret, "phone", phone), otpSubjectDigest(secret, "ip", address), otpDigest(secret, id, phone, code),
  ]);
  const { data, error } = await supabaseAdmin.rpc("blacksms_reserve_otp", {
    _id: id, _owner: ownerId, _phone: phoneDigest, _ip: ipDigest, _digest: codeDigest,
  });
  if (error) throw new Error("Could not reserve an OTP. Please try again later.");
  const result = reservationSchema.parse(data);
  if (!result.ok) return { sent: false as const, retryAfter: result.retryAfter };
  let sent = false;
  try {
    await sendBlackSms(config, phone, code);
    sent = true;
  } finally {
    const delivery = await supabaseAdmin.rpc("blacksms_finish_delivery", { _id: id, _owner: ownerId, _sent: sent });
    if (delivery.error || (sent && delivery.data !== true)) {
      throw new Error("OTP delivery could not be confirmed. Request another code later.");
    }
  }
  return { sent: true as const, challengeId: id, phone, expiresIn: result.expiresIn };
}

export async function verifyBlackSmsOtp(ownerId: string, id: string, phoneInput: string, code: string) {
  const phone = blackSmsPhone(phoneInput);
  const secret = process.env["BLACKSMS_OTP_HMAC_SECRET"] ?? "";
  const [phoneDigest, digest] = await Promise.all([
    otpSubjectDigest(secret, "phone", phone), otpDigest(secret, id, phone, code),
  ]);
  const { data, error } = await supabaseAdmin.rpc("blacksms_verify_otp", { _id: id, _owner: ownerId, _phone: phoneDigest, _digest: digest });
  if (error) throw new Error("OTP verification is unavailable. Please try again later.");
  // A one-use phone proof only; phone-login.server.ts alone decides whether it becomes a player session.
  return z.object({ verified: z.boolean() }).parse(data);
}