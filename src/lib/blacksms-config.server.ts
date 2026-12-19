import { supabaseAdmin } from "@/integrations/supabase/client.server";

async function encryptionKey(secret: string): Promise<CryptoKey> {
  if (!secret) throw new Error("SMS encryption is not configured.");
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptSmsKey(secret: string, value: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = new Uint8Array(await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode("blacksms-config-v1") },
    await encryptionKey(secret), new TextEncoder().encode(value)));
  return `v1.${btoa(String.fromCharCode(...iv))}.${btoa(String.fromCharCode(...ciphertext))}`;
}

export async function decryptSmsKey(secret: string, value: string): Promise<string> {
  try {
    const [version, ivText, cipherText] = value.split(".");
    if (version !== "v1" || !ivText || !cipherText) throw new Error();
    const iv = Uint8Array.from(atob(ivText), (character) => character.charCodeAt(0));
    const ciphertext = Uint8Array.from(atob(cipherText), (character) => character.charCodeAt(0));
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv, additionalData: new TextEncoder().encode("blacksms-config-v1") },
      await encryptionKey(secret), ciphertext);
    return new TextDecoder().decode(plain);
  } catch { throw new Error("Saved SMS credentials could not be loaded. Replace the API key."); }
}

export async function readSmsSettings() {
  const { data, error } = await supabaseAdmin.from("blacksms_settings")
    .select("sender_id, route, api_key_ciphertext").eq("id", true).single();
  if (error || !data) throw new Error("SMS settings are unavailable.");
  return data;
}

export async function smsSettingsSummary() {
  const row = await readSmsSettings();
  return { senderId: row.sender_id, route: row.route, keyConfigured: row.api_key_ciphertext !== null };
}

export async function saveSmsSettings(secret: string, input: { senderId: string; route: number; apiKey?: string }) {
  const { error } = await supabaseAdmin.from("blacksms_settings").update({
    sender_id: input.senderId, route: input.route, updated_at: new Date().toISOString(),
    ...(input.apiKey ? { api_key_ciphertext: await encryptSmsKey(secret, input.apiKey) } : {}),
  }).eq("id", true);
  if (error) throw new Error("SMS settings could not be saved.");
  return { ok: true };
}

export async function activeSmsConfig(secret: string) {
  const row = await readSmsSettings();
  if (!row.sender_id || !row.api_key_ciphertext) throw new Error("Configure BlackSMS in admin settings first.");
  return { senderId: row.sender_id, route: row.route, apiKey: await decryptSmsKey(secret, row.api_key_ciphertext) };
}