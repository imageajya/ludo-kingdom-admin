import { createFileRoute } from "@tanstack/react-router";
import { fetchTelegramPhoto } from "@/lib/kyc.server";

export const Route = createFileRoute("/api/kyc-photo")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const fileId = url.searchParams.get("fileId")?.trim();
        if (!fileId) {
          return new Response("Missing fileId", { status: 400 });
        }
        return fetchTelegramPhoto(fileId);
      },
    },
  },
});

