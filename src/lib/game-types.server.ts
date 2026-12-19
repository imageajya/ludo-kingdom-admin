import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { GAME_CATEGORIES, type GameCategory } from "./game-types";

const BUCKET = "mxpay-config";
const CATALOG_PATH = "game-catalog.json";

async function ensureBucket(): Promise<void> {
  const { data } = await supabaseAdmin.storage.getBucket(BUCKET);
  if (!data) {
    await supabaseAdmin.storage.createBucket(BUCKET, { public: false });
  }
}

export async function getGameCatalog(): Promise<GameCategory[]> {
  try {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(CATALOG_PATH);
    if (error || !data) return GAME_CATEGORIES;
    const parsed = JSON.parse(await data.text());
    return Array.isArray(parsed) && parsed.length > 0 ? (parsed as GameCategory[]) : GAME_CATEGORIES;
  } catch {
    return GAME_CATEGORIES;
  }
}

export async function saveGameCatalog(categories: GameCategory[]): Promise<GameCategory[]> {
  await ensureBucket();
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(CATALOG_PATH, new Blob([JSON.stringify(categories)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });
  if (error) throw new Error(`Could not save game catalog: ${error.message}`);
  return categories;
}
