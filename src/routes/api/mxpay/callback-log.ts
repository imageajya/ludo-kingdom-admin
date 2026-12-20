import { createFileRoute } from "@tanstack/react-router";
import { adminCallbackLog } from "@/lib/callback-log.server";

export const Route = createFileRoute("/api/mxpay/callback-log")({
  server: {
    handlers: {
      GET: ({ request }) => adminCallbackLog(request),
    },
  },
});

