import { createFileRoute } from "@tanstack/react-router";
import { readCallbackLog } from "@/lib/mxpay-config.server";

export const Route = createFileRoute("/api/mxpay/callback-log")({
  server: {
    handlers: {
      GET: async () => {
        const text = await readCallbackLog();
        return new Response(text, {
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "no-store",
          },
        });
      },
    },
  },
});

