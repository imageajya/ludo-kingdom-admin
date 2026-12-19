import { createFileRoute } from "@tanstack/react-router";
import { FundsUnavailable } from "@/components/FundsUnavailable";

export const Route = createFileRoute("/deposit")({
  head: () => ({
    meta: [
      { title: "Deposit — Ludo Royale" },
      {
        name: "description",
        content: "Deposit information. Payments and coin purchases are not available.",
      },
      { property: "og:title", content: "Deposit — Ludo Royale" },
      { property: "og:description", content: "Deposits are not available yet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <FundsUnavailable kind="Deposit" />,
});
