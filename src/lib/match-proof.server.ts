import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { telegramProof, MAX_PROOF_BYTES } from "./match-proof";
import { fetchTelegramPhoto } from "./kyc.server";

export async function readTelegramMatchProof(client: SupabaseClient<Database>, caller: string, betId: string, path: string) {
  const { data: bet, error } = await client.from("challenges")
    .select("creator_id,opponent_id,creator_proof,opponent_proof").eq("id", betId).maybeSingle();
  if (error || !bet || ![bet.creator_proof, bet.opponent_proof].includes(path))
    throw new Error("Screenshot not found or access denied.");
  if (![bet.creator_id, bet.opponent_id].includes(caller)) {
    const role = await client.rpc("has_role", { _user_id: caller, _role: "admin" });
    if (role.error || role.data !== true) throw new Error("Screenshot not found or access denied.");
  }
  const { fileId } = telegramProof(path);
  if (!fileId) throw new Error("Screenshot not found.");
  const response = await fetchTelegramPhoto(fileId);
  if (!response.ok) throw new Error("Could not open screenshot. Please try again.");
  const mime = response.headers.get("Content-Type")?.split(";")[0];
  if (!mime || !["image/png", "image/jpeg", "image/webp"].includes(mime)) throw new Error("Invalid screenshot format.");
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length > MAX_PROOF_BYTES) throw new Error("Screenshot is too large to preview.");
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:${mime};base64,${btoa(binary)}`;
}