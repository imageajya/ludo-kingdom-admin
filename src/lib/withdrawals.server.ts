import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { failFrom } from "./bets.server";

const BUCKET = "mxpay-config";
const SETTINGS_PATH = "withdrawal-settings.json";
const REQUESTS_PATH = "withdrawals.json";

export interface WithdrawalSettings {
  feePercent: number;
  minWithdraw: number;
}

export type WithdrawalMethod = "upi" | "bank";
export type WithdrawalStatus = "PENDING" | "PROCESSING" | "APPROVED" | "REJECTED";

export interface WithdrawalRequest {
  id: string;
  userId: string;
  userMobile?: string;
  amount: number;
  feePercent: number;
  feeAmount: number;
  netAmount: number;
  method: WithdrawalMethod;
  upiId?: string | undefined;
  accountHolder?: string | undefined;
  accountNumber?: string | undefined;
  ifsc?: string | undefined;
  bankName?: string | undefined;
  status: WithdrawalStatus;
  adminNote?: string | undefined;
  createdAt: string;
  updatedAt: string;
}

async function ensureBucket(): Promise<void> {
  const { data } = await supabaseAdmin.storage.getBucket(BUCKET);
  if (!data) {
    await supabaseAdmin.storage.createBucket(BUCKET, { public: false });
  }
}

export async function getWithdrawalSettings(): Promise<WithdrawalSettings> {
  try {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(SETTINGS_PATH);
    if (error || !data) return { feePercent: 0, minWithdraw: 50 };
    const parsed = JSON.parse(await data.text()) as Partial<WithdrawalSettings>;
    return {
      feePercent: Number.isFinite(parsed.feePercent) ? Number(parsed.feePercent) : 0,
      minWithdraw: Number.isFinite(parsed.minWithdraw) ? Number(parsed.minWithdraw) : 50,
    };
  } catch {
    return { feePercent: 0, minWithdraw: 50 };
  }
}

export async function saveWithdrawalSettings(input: WithdrawalSettings): Promise<WithdrawalSettings> {
  await ensureBucket();
  const clean: WithdrawalSettings = {
    feePercent: Math.max(0, Math.min(50, Number(input.feePercent) || 0)),
    minWithdraw: Math.max(10, Number(input.minWithdraw) || 50),
  };
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(SETTINGS_PATH, new Blob([JSON.stringify(clean)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });
  if (error) throw new Error(`Could not save withdrawal settings: ${error.message}`);
  return clean;
}

async function readAllWithdrawals(): Promise<WithdrawalRequest[]> {
  try {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(REQUESTS_PATH);
    if (error || !data) return [];
    const parsed = JSON.parse(await data.text());
    return Array.isArray(parsed) ? (parsed as WithdrawalRequest[]) : [];
  } catch {
    return [];
  }
}

async function writeAllWithdrawals(rows: WithdrawalRequest[]): Promise<void> {
  await ensureBucket();
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(REQUESTS_PATH, new Blob([JSON.stringify(rows)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });
  if (error) throw new Error(`Could not save withdrawal requests: ${error.message}`);
}

export async function listUserWithdrawals(userId: string): Promise<WithdrawalRequest[]> {
  const all = await readAllWithdrawals();
  return all.filter((r) => r.userId === userId);
}

async function resolveUserMobile(uid: string): Promise<string | undefined> {
  const { data } = await supabaseAdmin.auth.admin.getUserById(uid).catch(() => ({ data: null }));
  const raw = data?.user?.phone || data?.user?.email || "";
  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 10) return digits.slice(-10);
  const { data: prof } = await supabaseAdmin
    .from("profiles")
    .select("display_name")
    .eq("id", uid)
    .maybeSingle();
  return prof?.display_name || undefined;
}

export async function listAllWithdrawals(): Promise<WithdrawalRequest[]> {
  const all = await readAllWithdrawals();
  const uniqueIds = [...new Set(all.map((w) => w.userId))];
  const map = new Map<string, string>();
  await Promise.all(
    uniqueIds.map(async (uid) => {
      const m = await resolveUserMobile(uid);
      if (m) map.set(uid, m);
    }),
  );
  return all.map((w) => ({ ...w, ...(map.has(w.userId) ? { userMobile: map.get(w.userId)! } : {}) }));
}

export async function getWalletBreakdown(userId: string): Promise<{
  totalCoins: number;
  depositWallet: number;
  withdrawableWallet: number;
}> {
  const [{ data: wallet }, { data: txs }, allWithdrawals] = await Promise.all([
    supabaseAdmin.from("wallets").select("coins").eq("user_id", userId).maybeSingle(),
    supabaseAdmin
      .from("coin_transactions")
      .select("amount, reason, note")
      .eq("user_id", userId),
    readAllWithdrawals(),
  ]);

  const totalCoins = Math.max(0, Number(wallet?.coins ?? 0));
  const earnedCoins = (txs ?? []).reduce((sum, tx) => {
    const isWin = tx.reason === "bet_won";
    const isRef = typeof tx.note === "string" && tx.note.includes("referral bonus");
    return isWin || isRef ? sum + Math.max(0, Number(tx.amount ?? 0)) : sum;
  }, 0);

  const withdrawnCoins = allWithdrawals
    .filter((w) => w.userId === userId && w.status !== "REJECTED")
    .reduce((sum, w) => sum + Math.max(0, Number(w.amount ?? 0)), 0);

  const withdrawableWallet = Math.max(0, Math.min(totalCoins, earnedCoins - withdrawnCoins));
  const depositWallet = Math.max(0, totalCoins - withdrawableWallet);

  return { totalCoins, depositWallet, withdrawableWallet };
}

export async function createWithdrawalRequest(input: {
  userId: string;
  amount: number;
  method: WithdrawalMethod;
  upiId?: string | undefined;
  accountHolder?: string | undefined;
  accountNumber?: string | undefined;
  ifsc?: string | undefined;
  bankName?: string | undefined;
}): Promise<WithdrawalRequest> {
  const nowDate = new Date();
  const istMinutes = (nowDate.getUTCHours() * 60 + nowDate.getUTCMinutes() + 330) % 1440;
  const istHour = Math.floor(istMinutes / 60);
  if (istHour >= 0 && istHour < 8) {
    throw new Error("Withdrawals are closed from 12:00 AM to 8:00 AM IST.");
  }

  const allExisting = await readAllWithdrawals();
  const sixHoursMs = 6 * 60 * 60 * 1000;
  const recent = allExisting.find(
    (w) =>
      w.userId === input.userId &&
      w.status !== "REJECTED" &&
      nowDate.getTime() - new Date(w.createdAt).getTime() < sixHoursMs,
  );
  if (recent) {
    throw new Error("You can only request 1 withdrawal every 6 hours.");
  }

  const settings = await getWithdrawalSettings();
  const amount = Math.floor(Number(input.amount));
  if (!Number.isFinite(amount) || amount < settings.minWithdraw) {
    throw new Error(`Minimum withdrawal is ${settings.minWithdraw} coins.`);
  }

  const { withdrawableWallet } = await getWalletBreakdown(input.userId);
  if (amount > withdrawableWallet) {
    throw new Error(
      `Insufficient withdrawable balance. You have ${withdrawableWallet} coins in your Withdrawable Wallet.`,
    );
  }

  const feeAmount = Math.round((amount * settings.feePercent) / 100);
  const netAmount = Math.max(0, amount - feeAmount);
  const id = `WD-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

  const { error } = await supabaseAdmin.rpc("apply_coin_change", {
    _user: input.userId,
    _amount: -amount,
    _reason: "admin_adjustment",
    _challenge: null as unknown as string,
    _by: input.userId,
    _note: `Withdrawal request ${id} (${input.method.toUpperCase()})`,
  });
  if (error) failFrom(error);

  const now = new Date().toISOString();
  const record: WithdrawalRequest = {
    id,
    userId: input.userId,
    amount,
    feePercent: settings.feePercent,
    feeAmount,
    netAmount,
    method: input.method,
    upiId: input.upiId,
    accountHolder: input.accountHolder,
    accountNumber: input.accountNumber,
    ifsc: input.ifsc,
    bankName: input.bankName,
    status: "PENDING",
    createdAt: now,
    updatedAt: now,
  };

  const all = await readAllWithdrawals();
  all.unshift(record);
  await writeAllWithdrawals(all);
  return record;
}

export async function openWithdrawalForReview(id: string): Promise<WithdrawalRequest> {
  const all = await readAllWithdrawals();
  const target = all.find((r) => r.id === id);
  if (!target) throw new Error("Withdrawal request not found.");
  if (target.status === "PENDING") {
    target.status = "PROCESSING";
    target.updatedAt = new Date().toISOString();
    await writeAllWithdrawals(all);
  }
  const userMobile = await resolveUserMobile(target.userId);
  return { ...target, ...(userMobile ? { userMobile } : {}) };
}

export async function reviewWithdrawalRequest(input: {
  adminId: string;
  id: string;
  decision: "APPROVED" | "REJECTED";
  adminNote?: string | undefined;
}): Promise<WithdrawalRequest> {
  const all = await readAllWithdrawals();
  const target = all.find((r) => r.id === input.id);
  if (!target) throw new Error("Withdrawal request not found.");
  if (target.status !== "PENDING" && target.status !== "PROCESSING") {
    throw new Error(`Request is already ${target.status.toLowerCase()}.`);
  }

  if (input.decision === "REJECTED") {
    const { error } = await supabaseAdmin.rpc("apply_coin_change", {
      _user: target.userId,
      _amount: target.amount,
      _reason: "admin_adjustment",
      _challenge: null as unknown as string,
      _by: input.adminId,
      _note: `Withdrawal rejected & refunded (${target.id})${input.adminNote ? `: ${input.adminNote}` : ""}`,
    });
    if (error) failFrom(error);
  }

  target.status = input.decision;
  target.adminNote = input.adminNote;
  target.updatedAt = new Date().toISOString();
  await writeAllWithdrawals(all);
  return target;
}

