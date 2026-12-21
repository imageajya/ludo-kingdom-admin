import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { playerReportInput } from "./admin-player";

export const getAdminPlayerFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => playerReportInput.parse(d))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { readAdminPlayer } = await import("./admin-player.server");
    return readAdminPlayer(context.supabase, context.userId, data);
  });
