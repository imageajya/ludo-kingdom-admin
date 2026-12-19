import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { failFrom } from "./bets.server";

const BUCKET = "mxpay-config";
const REFERRALS_PATH = "referrals.json";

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

export async function claimReferral(userId: string, referrerId: string): Promise<{ ok: boolean }> {
  const cleanRef = referrerId.trim();
  if (!cleanRef || cleanRef === userId) return { ok: false };

  const all = await readReferrals();
  if (all[userId]) return { ok: true }; // Already referred

  await ensureBucket();
  all[userId] = { referrerId: cleanRef, createdAt: new Date().toISOString() };
  await supabaseAdmin.storage
    .from(BUCKET)
    .upload(REFERRALS_PATH, new Blob([JSON.stringify(all)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });

  return { ok: true };
}

export async function getReferralSummary(userId: string): Promise<{ count: number }> {
  const all = await readReferrals();
  const count = Object.values(all).filter((r) => r.referrerId === userId).length;
  return { count };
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

