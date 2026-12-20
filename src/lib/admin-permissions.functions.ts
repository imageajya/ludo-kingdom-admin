import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./admin.server";
import { ALL_ADMIN_PERMISSIONS, type AdminPermission } from "./admin-permissions";
import {
  getAdminPermissions,
  readAllAdminPermissions,
  saveAdminPermissions,
} from "./admin-permissions.server";

const permissionEnum = z.enum([
  "overview",
  "players",
  "kyc",
  "bets",
  "deposits",
  "withdrawals",
  "transactions",
  "settings",
]);

export const getMyAdminPermissionsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return getAdminPermissions(context.userId);
  });

export const getAllAdminPermissionsFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return readAllAdminPermissions();
  });

export const saveAdminPermissionsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) =>
    z
      .object({
        userId: z.string().uuid(),
        permissions: z.array(permissionEnum),
      })
      .parse(d),
  )
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    const callerPerms = await getAdminPermissions(context.userId);
    if (callerPerms.length < ALL_ADMIN_PERMISSIONS.length && !callerPerms.includes("players")) {
      throw new Error("You do not have permission to manage admin permissions.");
    }
    const allPerms = await readAllAdminPermissions();
    if (!allPerms[data.userId] && data.userId !== context.userId && callerPerms.length < ALL_ADMIN_PERMISSIONS.length) {
      throw new Error("You cannot modify a Super Admin's permissions.");
    }
    setResponseHeader("Cache-Control", "no-store");
    return saveAdminPermissions(data.userId, data.permissions as AdminPermission[]);
  });

