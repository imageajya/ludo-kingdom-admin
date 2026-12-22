import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BUCKET = "mxpay-config";
const KYC_PATH = "kyc-records.json";
const TELEGRAM_CONFIG_PATH = "telegram-kyc-config.json";

export interface TelegramKycConfig {
  botToken?: string | undefined;
  chatId?: string | undefined;
}

export async function getTelegramKycConfig(): Promise<TelegramKycConfig> {
  try {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(TELEGRAM_CONFIG_PATH);
    if (error || !data) return {};
    return (JSON.parse(await data.text()) as TelegramKycConfig) || {};
  } catch {
    return {};
  }
}

export async function saveTelegramKycConfig(input: {
  chatId: string;
  botToken?: string | undefined;
}): Promise<{ ok: boolean }> {
  await ensureBucket();
  const existing = await getTelegramKycConfig();
  const next: TelegramKycConfig = {
    chatId: input.chatId.trim(),
    botToken: input.botToken?.trim() || existing.botToken,
  };
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(TELEGRAM_CONFIG_PATH, new Blob([JSON.stringify(next)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });
  if (error) throw new Error(`Could not save Telegram settings: ${error.message}`);
  return { ok: true };
}

async function sendKycToTelegram(params: {
  mobile: string;
  fullName: string;
  panNumber: string;
  aadhaarNumber: string;
  photosBase64: string[];
}): Promise<string[]> {
  const cfg = await getTelegramKycConfig();
  const botToken = cfg.botToken || process.env["TELEGRAM_BOT_TOKEN"]?.trim();
  const chatId = cfg.chatId || process.env["TELEGRAM_ADMIN_CHAT_ID"]?.trim();
  if (!botToken || !chatId) return [];

  const caption =
    `New KYC Submission\n` +
    `Name: ${params.fullName}\n` +
    `Mobile: ${params.mobile}\n` +
    `PAN: ${params.panNumber}\n` +
    `Aadhaar: ${params.aadhaarNumber}`;

  const fileIds: string[] = [];
  for (let i = 0; i < params.photosBase64.length; i++) {
    const dataUrl = params.photosBase64[i];
    if (!dataUrl) continue;
    const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match?.[1] || !match[2]) continue;
    const mime = match[1];
    const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
    const form = new FormData();
    form.append("chat_id", chatId);
    form.append("photo", new Blob([bytes], { type: mime }), `kyc-${i + 1}.jpg`);
    if (i === 0) form.append("caption", caption);
    try {
      const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
        method: "POST",
        body: form,
      });
      if (res.ok) {
        const json = (await res.json()) as {
          ok?: boolean;
          result?: { photo?: Array<{ file_id: string }> };
        };
        const photos = json.result?.photo;
        if (photos && photos.length > 0) {
          const lastPhoto = photos[photos.length - 1];
          if (lastPhoto) fileIds.push(lastPhoto.file_id);
        }
      }
    } catch {
      // ignore individual photo errors
    }
  }
  return fileIds;
}

export async function sendMatchProofToTelegram(params: {
  betId: string;
  userId: string;
  bytes: Uint8Array;
  mime: string;
}): Promise<string> {
  const cfg = await getTelegramKycConfig();
  const botToken = cfg.botToken || process.env["TELEGRAM_BOT_TOKEN"]?.trim();
  const chatId = cfg.chatId || process.env["TELEGRAM_ADMIN_CHAT_ID"]?.trim();
  if (!botToken || !chatId) {
    throw new Error("Telegram bot is not configured for match screenshots.");
  }
  const { data: authData } = await supabaseAdmin.auth.admin
    .getUserById(params.userId)
    .catch(() => ({ data: null }));
  const raw = authData?.user?.phone || authData?.user?.email || "";
  const digits = raw.replace(/\D/g, "");
  let userContact = digits.length >= 10 ? digits.slice(-10) : "";
  if (!userContact) {
    const { data: prof } = await supabaseAdmin
      .from("profiles")
      .select("display_name")
      .eq("id", params.userId)
      .maybeSingle();
    userContact = prof?.display_name || params.userId;
  }

  const form = new FormData();
  form.append("chat_id", chatId);
  form.append("photo", new Blob([params.bytes], { type: params.mime }), `match-${params.betId}.jpg`);
  form.append("caption", `Match Win Screenshot\nBet ID: ${params.betId}\nMobile: ${userContact}`);
  const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
    method: "POST",
    body: form,
  });
  if (!res.ok) throw new Error("Screenshot upload to Telegram failed.");
  const json = (await res.json()) as {
    ok?: boolean;
    result?: { photo?: Array<{ file_id: string }> };
  };
  const photos = json.result?.photo;
  if (!photos || photos.length === 0) throw new Error("Telegram did not return photo ID.");
  return `tg:${photos[photos.length - 1].file_id}`;
}

export async function fetchTelegramPhoto(fileId: string): Promise<Response> {
  const cfg = await getTelegramKycConfig();
  const botToken = cfg.botToken || process.env["TELEGRAM_BOT_TOKEN"]?.trim();
  if (!botToken) {
    return new Response("Telegram bot not configured", { status: 404 });
  }
  const infoRes = await fetch(
    `https://api.telegram.org/bot${botToken}/getFile?file_id=${encodeURIComponent(fileId)}`,
  );
  if (!infoRes.ok) return new Response("Photo not found", { status: 404 });
  const info = (await infoRes.json()) as { ok?: boolean; result?: { file_path?: string } };
  const filePath = info.result?.file_path;
  if (!filePath) return new Response("Photo path missing", { status: 404 });

  const fileRes = await fetch(`https://api.telegram.org/file/bot${botToken}/${filePath}`);
  if (!fileRes.ok) return new Response("Could not load photo", { status: 502 });
  const ext = filePath.split(".").pop()?.toLowerCase();
  const contentType =
    ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
  return new Response(fileRes.body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": "inline",
      "Cache-Control": "private, max-age=300",
    },
  });
}

export type KycStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface KycRecord {
  userId: string;
  userMobile?: string;
  fullName: string;
  panNumber?: string;
  aadhaarNumber?: string;
  idType?: "PAN" | "AADHAAR";
  idNumber?: string;
  telegramFileIds?: string[];
  status: KycStatus;
  adminNote?: string | undefined;
  submittedAt: string;
  reviewedAt?: string | undefined;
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
  panNumber: string;
  aadhaarNumber: string;
  photosBase64?: string[];
}): Promise<KycRecord> {
  await ensureBucket();
  let telegramFileIds: string[] = [];
  if (input.photosBase64 && input.photosBase64.length > 0) {
    const { data: authData } = await supabaseAdmin.auth.admin.getUserById(input.userId);
    const raw = authData?.user?.phone || authData?.user?.email || "";
    const digits = raw.replace(/\D/g, "");
    const mobile = digits.length >= 10 ? digits.slice(-10) : input.userId;

    telegramFileIds = await sendKycToTelegram({
      mobile,
      fullName: (input.fullName ?? "").trim(),
      panNumber: (input.panNumber ?? "").trim().toUpperCase(),
      aadhaarNumber: (input.aadhaarNumber ?? "").trim(),
      photosBase64: input.photosBase64,
    });
  }

  const all = await readAllKyc();
  const record: KycRecord = {
    userId: input.userId,
    fullName: (input.fullName ?? "").trim(),
    panNumber: (input.panNumber ?? "").trim().toUpperCase(),
    aadhaarNumber: (input.aadhaarNumber ?? "").trim(),
    telegramFileIds,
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
  adminNote?: string | undefined;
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

export async function deleteUserKyc(userId: string): Promise<{ ok: boolean }> {
  await ensureBucket();
  const all = await readAllKyc();
  if (!all[userId]) return { ok: true };
  delete all[userId];
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(KYC_PATH, new Blob([JSON.stringify(all)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });
  if (error) {
    throw new Error(`Could not delete KYC: ${error.message}`);
  }
  return { ok: true };
}

