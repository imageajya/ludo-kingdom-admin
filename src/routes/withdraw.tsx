import { createFileRoute } from "@tanstack/react-router";
import { FundsUnavailable } from "@/components/FundsUnavailable";

export const Route = createFileRoute("/withdraw")({
  head: () => ({
    meta: [
      { title: "Withdraw — Ludo Royale" },
      {
        name: "description",
        content: "Withdrawal information. Withdrawals and coin cash-outs are not available.",
      },
      { property: "og:title", content: "Withdraw — Ludo Royale" },
      { property: "og:description", content: "Withdrawals are not available yet." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <FundsUnavailable kind="Withdraw" />,
});
