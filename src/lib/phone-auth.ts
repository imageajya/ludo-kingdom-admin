import { supabase } from "@/integrations/supabase/client";

/** BlackSMS delivers only to Indian mobile numbers, so login accepts 10 digits with an optional +91. */
export function normalizePhone(input: string): string {
  const phone = input
    .trim()
    .replace(/[\s()-]/g, "")
    .replace(/^\+91/, "");
  if (!/^[6-9]\d{9}$/.test(phone)) throw new Error("Enter a valid 10-digit Indian mobile number.");
  return phone;
}

export function registrationName(input: string): string {
  const name = input.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 24)
    throw new Error("Your name must be between 2 and 24 characters.");
  return name;
}

export function loginOtp(input: string): string {
  const code = input.trim();
  if (!/^\d{6}$/.test(code)) throw new Error("Enter the 6-digit OTP from your SMS.");
  return code;
}

export function loginProblem(reason: string, retryAfter?: number): string {
  if (reason === "not_registered") return "This number is not registered. Register first.";
  if (reason === "blocked") return "Your account is suspended. Contact the admin for help. No OTP will be sent while your account is suspended.";
  if (reason === "wait") {
    const wait =
      retryAfter && retryAfter > 90
        ? `${Math.ceil(retryAfter / 60)} minutes`
        : `${retryAfter ?? 60} seconds`;
    return `Wait ${wait} before requesting a new OTP.`;
  }
  if (reason === "invalid_code")
    return "The OTP is incorrect or has expired. Enter the correct OTP or request a new one.";
  return "The OTP service is currently unavailable. Please try again later.";
}

/** Exchanges the one-time token the backend issues after OTP verification for a signed-in session. */
export async function finishPhoneLogin(tokenHash: string): Promise<void> {
  const { data, error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "email" });
  if (error || !data.session || !data.user)
    throw new Error("Could not complete login. Request a new OTP and try again.");
}
