import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { blackSmsPhone } from "./blacksms-otp.server";
import { requestBlackSmsOtp, verifyBlackSmsOtp } from "./blacksms.server";

/** Login codes belong to nobody until verified; a signed-in admin's test code can never be used here. */
export const LOGIN_OWNER = "00000000-0000-0000-0000-000000000000";

/** Reserved .invalid domain: this address can never receive mail, so it cannot be used to reset into the account. */
export function phoneLoginEmail(phoneInput: string): string {
  return `p91${blackSmsPhone(phoneInput)}@phone-login.invalid`;
}

export type LoginProblem = "not_registered" | "blocked" | "wait" | "unavailable" | "invalid_code";
export type OtpRequestResult =
  | { sent: true; challengeId: string; expiresIn: number }
  | { sent: false; reason: LoginProblem; retryAfter?: number };
export type LoginResult = { ok: true; tokenHash: string } | { ok: false; reason: LoginProblem };

export interface LoginDeps {
  findAccount(phone: string): Promise<string | null>;
  isBlocked(userId: string): Promise<boolean>;
  sendOtp(phone: string, address: string): Promise<{ sent: true; challengeId: string; expiresIn: number } | { sent: false; retryAfter: number }>;
  verifyOtp(challengeId: string, phone: string, code: string): Promise<boolean>;
  createAccount(phone: string, name: string): Promise<string | null>;
  mintToken(phone: string, userId: string): Promise<string | null>;
}

async function findAccount(phone: string): Promise<string | null> {
  const { data, error } = await supabaseAdmin.rpc("phone_login_account", { _email: phoneLoginEmail(phone) });
  if (error) throw new Error("Account lookup failed.");
  return data ?? null;
}

const liveDeps: LoginDeps = {
  findAccount,
  async isBlocked(userId) {
    const { data, error } = await supabaseAdmin.from("profiles").select("is_blocked").eq("id", userId).maybeSingle();
    if (error || !data) throw new Error("Account status lookup failed.");
    return data.is_blocked;
  },
  async sendOtp(phone, address) {
    const result = await requestBlackSmsOtp(LOGIN_OWNER, phone, address);
    return result.sent ? { sent: true, challengeId: result.challengeId, expiresIn: result.expiresIn } : result;
  },
  async verifyOtp(challengeId, phone, code) {
    return (await verifyBlackSmsOtp(LOGIN_OWNER, challengeId, phone, code)).verified;
  },
  async createAccount(phone, name) {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: phoneLoginEmail(phone), email_confirm: true, phone: `+91${phone}`, phone_confirm: true,
      user_metadata: { full_name: name },
    });
    if (!error && data.user) return data.user.id;
    // Two verified requests for one number can race; the account that won is the right one.
    return findAccount(phone);
  },
  async mintToken(phone, userId) {
    const { data, error } = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: phoneLoginEmail(phone) });
    if (error || !data.user || data.user.id !== userId || !data.properties?.hashed_token) return null;
    return data.properties.hashed_token;
  },
};

/** Sends a login code. Login (no name) never texts a number that has no account. */
export async function requestLoginOtp(phoneInput: string, registering: boolean, address: string,
  deps: LoginDeps = liveDeps): Promise<OtpRequestResult> {
  const phone = blackSmsPhone(phoneInput);
  try {
    const account = await deps.findAccount(phone);
    if (!account && !registering) return { sent: false, reason: "not_registered" };
    if (account && await deps.isBlocked(account)) return { sent: false, reason: "blocked" };
    const result = await deps.sendOtp(phone, address);
    if (!result.sent) return { sent: false, reason: "wait", retryAfter: result.retryAfter };
    return { sent: true, challengeId: result.challengeId, expiresIn: result.expiresIn };
  } catch {
    // Provider details may echo the number or credentials, so they are never logged or returned.
    return { sent: false, reason: "unavailable" };
  }
}

/** The only place a player session token is issued: after this phone's one-time code was verified. */
export async function completePhoneLogin(phoneInput: string, challengeId: string, code: string,
  name: string | undefined, deps: LoginDeps = liveDeps): Promise<LoginResult> {
  const phone = blackSmsPhone(phoneInput);
  try {
    if (!await deps.verifyOtp(challengeId, phone, code)) return { ok: false, reason: "invalid_code" };
    let account = await deps.findAccount(phone);
    if (!account) {
      if (name === undefined) return { ok: false, reason: "not_registered" };
      account = await deps.createAccount(phone, name);
      if (!account) return { ok: false, reason: "unavailable" };
    }
    if (await deps.isBlocked(account)) return { ok: false, reason: "blocked" };
    const tokenHash = await deps.mintToken(phone, account);
    return tokenHash ? { ok: true, tokenHash } : { ok: false, reason: "unavailable" };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
