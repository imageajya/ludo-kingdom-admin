import { supabase } from "@/integrations/supabase/client";

/** BlackSMS delivers only to Indian mobile numbers, so login accepts 10 digits with an optional +91. */
export function normalizePhone(input: string): string {
  const phone = input.trim().replace(/[\s()-]/g, "").replace(/^\+91/, "");
  if (!/^[6-9]\d{9}$/.test(phone)) throw new Error("Sahi 10-digit Indian mobile number dalein.");
  return phone;
}

export function registrationName(input: string): string {
  const name = input.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 24) throw new Error("Naam 2 se 24 characters ka hona chahiye.");
  return name;
}

export function loginOtp(input: string): string {
  const code = input.trim();
  if (!/^\d{6}$/.test(code)) throw new Error("SMS mein aaya 6 digits ka OTP dalein.");
  return code;
}

export function loginProblem(reason: string, retryAfter?: number): string {
  if (reason === "not_registered") return "Yeh number registered nahi hai. Pehle Register karein.";
  if (reason === "blocked") return "Yeh account band hai. Site owner se sampark karein.";
  if (reason === "wait") {
    const wait = retryAfter && retryAfter > 90 ? `${Math.ceil(retryAfter / 60)} minute` : `${retryAfter ?? 60} second`;
    return `Naya OTP mangne se pehle ${wait} rukein.`;
  }
  if (reason === "invalid_code") return "OTP galat ya expire ho gaya hai. Sahi OTP dalein ya naya OTP mangayein.";
  return "OTP service abhi kaam nahi kar rahi. Thodi der baad dobara try karein.";
}

/** Exchanges the one-time token the backend issues after OTP verification for a signed-in session. */
export async function finishPhoneLogin(tokenHash: string): Promise<void> {
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
  if (error || !data.session || !data.user) throw new Error("Login poora nahi hua. Naya OTP mangakar dobara try karein.");
}
