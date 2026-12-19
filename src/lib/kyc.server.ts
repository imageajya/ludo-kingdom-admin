import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BUCKET = "mxpay-config";
const KYC_PATH = "kyc-records.json";

export type KycStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface KycRecord {
  userId: string;
  fullName: string;
  idType: "PAN" | "AADHAAR";
  idNumber: string;
  status: KycStatus;
  adminNote?: string;
  submittedAt: string;
  reviewedAt?: string;
}

async function ensureBucket(): Promise<void> {
  const { data } = await supabaseAdmin.storage.getBucket(BUCKET);
  if (!data) {
    await supabaseAdmin.storage.createBucket(BUCKET, { public: false });
  }
}

export async function readAllKyc(): Promise<Record<string, KycRecord>> {
  try {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(KYC_PATH);
    if (error || !data) return {};
    const parsed = JSON.parse(await data.text());
    return parsed && typeof parsed === "object" ? (parsed as Record<string, KycRecord>) : {};
  } catch {
    return {};
  }
}

export async function getUserKyc(userId: string): Promise<KycRecord | null> {
  const all = await readAllKyc();
  return all[userId] ?? null;
}

export async function saveUserKyc(input: {
  userId: string;
  fullName: string;
  idType: "PAN" | "AADHAAR";
  idNumber: string;
}): Promise<KycRecord> {
  await ensureBucket();
  const all = await readAllKyc();
  const record: KycRecord = {
    userId: input.userId,
    fullName: input.fullName.trim(),
    idType: input.idType,
    idNumber: input.idNumber.trim().toUpperCase(),
    status: "PENDING",
    submittedAt: new Date().toISOString(),
  };
  all[input.userId] = record;

  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(KYC_PATH, new Blob([JSON.stringify(all)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });

  if (error) {
    throw new Error(`Could not save KYC: ${error.message}`);
  }
  return record;
}

export async function reviewUserKyc(input: {
  userId: string;
  decision: "APPROVED" | "REJECTED";
  adminNote?: string;
}): Promise<KycRecord> {
  await ensureBucket();
  const all = await readAllKyc();
  const existing = all[input.userId];
  if (!existing) throw new Error("KYC record not found.");

  const updated: KycRecord = {
    ...existing,
    status: input.decision,
    adminNote: input.adminNote,
    reviewedAt: new Date().toISOString(),
  };
  all[input.userId] = updated;

  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(KYC_PATH, new Blob([JSON.stringify(all)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });

  if (error) {
    throw new Error(`Could not update KYC: ${error.message}`);
  }
  return updated;
}

