import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const getTelegramMatchProofFn = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ betId: z.string().uuid(), path: z.string().min(1).max(1000) }).parse(d))
  .handler(async ({ context, data }) => {
    setResponseHeader("Cache-Control", "no-store");
    const { readTelegramMatchProof } = await import("./match-proof.server");
    return readTelegramMatchProof(context.supabase, context.userId, data.betId, data.path);
  });