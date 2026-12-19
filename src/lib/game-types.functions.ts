import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { assertAdmin } from "./admin.server";
import type { GameCategory } from "./game-types";
import { getGameCatalog, saveGameCatalog } from "./game-types.server";

export const getGameCatalogFn = createServerFn({ method: "GET" }).handler(async () => {
  setResponseHeader("Cache-Control", "no-store");
  return getGameCatalog();
});

const categorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  note: z.string().optional(),
  games: z.array(
    z.object({
      name: z.string().min(1),
      note: z.string().optional(),
    }),
  ),
});

export const saveGameCatalogFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ categories: z.array(categorySchema) }).parse(d))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.supabase, context.userId);
    setResponseHeader("Cache-Control", "no-store");
    return saveGameCatalog(data.categories as GameCategory[]);
  });
