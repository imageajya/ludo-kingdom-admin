import { supabaseAdmin } from "@/integrations/supabase/client.server";

const BUCKET = "mxpay-config";
const OBJECT_PATH = "config.json";

let cachedCiphertext: string | null = null;

function getEncryptionSecret(): string {
  return (
    process.env["MXPAY_CONFIG_ENCRYPTION_SECRET"] ||
    process.env["BLACKSMS_CONFIG_ENCRYPTION_SECRET"] ||
    process.env["SUPABASE_SERVICE_ROLE_KEY"] ||
    "ludo-royale-mxpay-local-secret"
  );
}

async function encryptionKey(secret: string): Promise<CryptoKey> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function encryptApiKey(value: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: new TextEncoder().encode("mxpay-config-v1") },
      await encryptionKey(getEncryptionSecret()),
      new TextEncoder().encode(value),
    ),
  );
  return `v1.${btoa(String.fromCharCode(...iv))}.${btoa(String.fromCharCode(...ciphertext))}`;
}

async function decryptApiKey(value: string): Promise<string> {
  const [version, ivText, cipherText] = value.split(".");
  if (version !== "v1" || !ivText || !cipherText) {
    throw new Error("Invalid saved MxPay key format.");
  }
  const iv = Uint8Array.from(atob(ivText), (c) => c.charCodeAt(0));
  const ciphertext = Uint8Array.from(atob(cipherText), (c) => c.charCodeAt(0));
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode("mxpay-config-v1") },
    await encryptionKey(getEncryptionSecret()),
    ciphertext,
  );
  return new TextDecoder().decode(plain);
}

async function ensureBucket(): Promise<void> {
  const { data } = await supabaseAdmin.storage.getBucket(BUCKET);
  if (!data) {
    await supabaseAdmin.storage.createBucket(BUCKET, { public: false });
  }
}

async function readStoredCiphertext(): Promise<string | null> {
  if (cachedCiphertext) return cachedCiphertext;
  try {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(OBJECT_PATH);
    if (error || !data) return null;
    const raw = JSON.parse(await data.text()) as { apiKeyCiphertext?: string };
    cachedCiphertext = raw.apiKeyCiphertext || null;
    return cachedCiphertext;
  } catch {
    return null;
  }
}

export async function mxPaySettingsSummary(): Promise<{ keyConfigured: boolean }> {
  const hasStored = Boolean(await readStoredCiphertext());
  const hasEnv = Boolean(process.env["PAYHUB_KEY"]?.trim());
  return { keyConfigured: hasStored || hasEnv };
}

export async function saveMxPaySettings(apiKey: string): Promise<{ ok: boolean }> {
  const trimmed = apiKey.trim();
  if (!trimmed) throw new Error("API key is required.");
  const apiKeyCiphertext = await encryptApiKey(trimmed);

  await ensureBucket();
  const payload = JSON.stringify({ apiKeyCiphertext, updatedAt: new Date().toISOString() });
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(OBJECT_PATH, new Blob([payload], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });

  if (error) {
    throw new Error(`Could not save MxPay key: ${error.message}`);
  }

  cachedCiphertext = apiKeyCiphertext;
  return { ok: true };
}

export async function resolveMxPayApiKey(): Promise<string> {
  const stored = await readStoredCiphertext();
  if (stored) {
    return decryptApiKey(stored);
  }
  const envKey = process.env["PAYHUB_KEY"]?.trim();
  if (envKey) return envKey;
  throw new Error("Payment gateway is not configured. Add the MxPay API key in admin settings.");
}
