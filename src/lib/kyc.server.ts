import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BUCKET = "mxpay-config";
const KYC_PATH = "kyc-records.json";

export interface KycRecord {
  userId: string;
  fullName: string;
  idType: "PAN" | "AADHAAR";
  idNumber: string;
  submittedAt: string;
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
