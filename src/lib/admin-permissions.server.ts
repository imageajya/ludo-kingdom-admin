import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { ALL_ADMIN_PERMISSIONS, type AdminPermission } from "./admin-permissions";

const BUCKET = "mxpay-config";
const PERMS_PATH = "admin-permissions.json";

async function ensureBucket(): Promise<void> {
  const { data } = await supabaseAdmin.storage.getBucket(BUCKET);
  if (!data) {
    await supabaseAdmin.storage.createBucket(BUCKET, { public: false });
  }
}

export async function readAllAdminPermissions(): Promise<Record<string, AdminPermission[]>> {
  try {
    const { data, error } = await supabaseAdmin.storage.from(BUCKET).download(PERMS_PATH);
    if (error || !data) return {};
    const parsed = JSON.parse(await data.text());
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, AdminPermission[]>)
      : {};
  } catch {
    return {};
  }
}

export async function getAdminPermissions(userId: string): Promise<AdminPermission[]> {
  const all = await readAllAdminPermissions();
  return all[userId] ?? ALL_ADMIN_PERMISSIONS;
}

export async function saveAdminPermissions(
  userId: string,
  permissions: AdminPermission[],
): Promise<AdminPermission[]> {
  await ensureBucket();
  const all = await readAllAdminPermissions();
  all[userId] = permissions;
  const { error } = await supabaseAdmin.storage
    .from(BUCKET)
    .upload(PERMS_PATH, new Blob([JSON.stringify(all)], { type: "application/json" }), {
      upsert: true,
      contentType: "application/json",
    });
  if (error) throw new Error(`Could not save permissions: ${error.message}`);
  return permissions;
}
