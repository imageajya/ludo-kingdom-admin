import { createFileRoute } from "@tanstack/react-router";
import { appendCallbackLog } from "@/lib/mxpay-config.server";
import { handleMxPayCallback, type MxPayCallbackPayload } from "@/lib/mxpay.server";

export const Route = createFileRoute("/api/mxpay/callback")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const rawBody = await request.text();
          await appendCallbackLog(rawBody);
          const payload = JSON.parse(rawBody) as MxPayCallbackPayload;
          const result = await handleMxPayCallback(payload);
          return new Response(JSON.stringify(result), {
            status: result.ok ? 200 : 400,
            headers: { "Content-Type": "application/json" },
          });
        } catch {
          return new Response(JSON.stringify({ ok: false }), {
            status: 400,
            headers: { "Content-Type": "application/json" },
          });
        }
      },
    },
  },
});
