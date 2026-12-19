import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { failFrom } from "./bets.server";

const BUCKET = "mxpay-config";
const REFERRALS_PATH = "referrals.json";
const INVITE_CODES_PATH = "invite-codes.json";

function generateInviteCode(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let code = "";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  for (const b of bytes) {
    code += chars[b % chars.length];
  }
  return code;
}

async function readInviteCodes(): Promise<Record<string, string>> {
  try {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(INVITE_CODES_PATH);
    if (error || !data) return {};
    const parsed = JSON.parse(await data.text());
    return parsed && typeof parsed === "object" ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

async function getOrCreateInviteCode(userId: string): Promise<string> {
  const codes = await readInviteCodes();
  if (codes[userId]) return codes[userId];

  await ensureBucket();
  const existingSet = new Set(Object.values(codes));
  let code = generateInviteCode();
  while (existingSet.has(code)) {
    code = generateInviteCode();
  }
  codes[userId] = code;
  await supabaseAdmin.storage
    .from(BUCKET)
    .upload(INVITE_CODES_PATH, new Blob([JSON.stringify(codes)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });
  return code;
}

export interface ReferralEntry {
  referrerId: string;
  createdAt: string;
}

async function ensureBucket(): Promise<void> {
  const { data } = await supabaseAdmin.storage.getBucket(BUCKET);
  if (!data) {
    await supabaseAdmin.storage.createBucket(BUCKET, { public: false });
  }
}

async function readReferrals(): Promise<Record<string, ReferralEntry>> {
  try {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(REFERRALS_PATH);
    if (error || !data) return {};
    const parsed = JSON.parse(await data.text());
    return parsed && typeof parsed === "object" ? (parsed as Record<string, ReferralEntry>) : {};
  } catch {
    return {};
  }
}

export async function claimReferral(userId: string, inviteOrId: string): Promise<{ ok: boolean }> {
  const clean = inviteOrId.trim().toLowerCase();
  if (!clean) return { ok: false };

  const codes = await readInviteCodes();
  const matchedUserId =
    Object.entries(codes).find(([, code]) => code.toLowerCase() === clean)?.[0] ?? inviteOrId.trim();

  if (!matchedUserId || matchedUserId === userId) return { ok: false };

  const all = await readReferrals();
  if (all[userId]) return { ok: true }; // Already referred

  await ensureBucket();
  all[userId] = { referrerId: matchedUserId, createdAt: new Date().toISOString() };
  await supabaseAdmin.storage
    .from(BUCKET)
    .upload(REFERRALS_PATH, new Blob([JSON.stringify(all)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });

  return { ok: true };
}

export async function getReferralSummary(
  userId: string,
): Promise<{ count: number; inviteCode: string }> {
  const [all, inviteCode] = await Promise.all([readReferrals(), getOrCreateInviteCode(userId)]);
  const count = Object.values(all).filter((r) => r.referrerId === userId).length;
  return { count, inviteCode };
}

export async function creditReferralBonusOnWin(params: {
  adminId: string;
  betId: string;
  winnerId: string;
}): Promise<void> {
  const all = await readReferrals();
  const entry = all[params.winnerId];
  if (!entry?.referrerId) return;

  const { data: challenge } = await supabaseAdmin
    .from("challenges")
    .select("amount")
    .eq("id", params.betId)
    .maybeSingle();

  const betAmount = Number(challenge?.amount ?? 0);
  const bonus = Math.floor(betAmount * 0.01);
  if (!Number.isFinite(bonus) || bonus <= 0) return;

  const { error } = await supabaseAdmin.rpc("apply_coin_change", {
    _user: entry.referrerId,
    _amount: bonus,
    _reason: "admin_adjustment",
    _challenge: params.betId,
    _by: params.adminId,
    _note: `1% referral bonus from match ${params.betId}`,
  });
  if (error) failFrom(error);
}

