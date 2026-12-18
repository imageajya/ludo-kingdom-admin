import { supabase } from "@/integrations/supabase/client";

export function normalizePhone(input: string): string {
  const phone = input.trim().replace(/[\s()-]/g, "");
  if (/^[6-9]\d{9}$/.test(phone)) return `+91${phone}`;
  if (!/^\+[1-9]\d{7,14}$/.test(phone)) {
    throw new Error("Sahi mobile number dalein. India ke liye 10 digits, ya country code ke saath + number dalein.");
  }
  return phone;
}

export function registrationName(input: string): string {
  const name = input.trim().replace(/\s+/g, " ");
  if (name.length < 2 || name.length > 24) throw new Error("Naam 2 se 24 characters ka hona chahiye.");
  return name;
}

export async function sendPhoneOtp(phoneInput: string, name?: string): Promise<string> {
  const phone = normalizePhone(phoneInput);
  const { error } = await supabase.auth.signInWithOtp({
    phone,
    options: {
      channel: "sms",
      shouldCreateUser: name !== undefined,
      ...(name !== undefined ? { data: { full_name: registrationName(name) } } : {}),
    },
  });
  if (error) {
    if (error.code === "sms_send_failed" || error.code === "phone_provider_disabled") {
      throw new Error("SMS OTP abhi available nahi hai. Site owner ko Phone sign-in aur SMS provider ki settings check karni hongi.");
    }
    if (error.status === 429) throw new Error("OTP dobara mangne se pehle thodi der rukein.");
    throw new Error("OTP nahi bhej paye. Number check karein; naye user pehle Register karein. SMS service ki settings bhi zaroori hain.");
  }
  return phone;
}

export async function verifyPhoneOtp(phone: string, input: string): Promise<void> {
  const token = input.trim();
  if (!/^\d{4,8}$/.test(token)) throw new Error("SMS mein aaya 4 se 8 digits ka OTP dalein.");
  const { data, error } = await supabase.auth.verifyOtp({ phone: normalizePhone(phone), token, type: "sms" });
  if (error || !data.session || !data.user) {
    throw new Error("OTP galat ya expire ho gaya hai. Sahi OTP dalein ya naya OTP mangayein.");
  }
}