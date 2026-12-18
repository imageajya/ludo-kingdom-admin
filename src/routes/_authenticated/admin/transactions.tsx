import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Pagination } from "@/components/Pagination";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { adminTransactionsQuery } from "@/lib/queries";
import { formatDateTime, reasonLabel } from "@/lib/format";
export const Route = createFileRoute("/_authenticated/admin/transactions")({
  validateSearch: z.object({ page: z.number().default(1).catch(1) }),
  loaderDeps: ({ search }) => ({ page: Math.max(1, search.page) }),
  loader: async ({ context, deps }) => {
    await context.queryClient.ensureQueryData(adminTransactionsQuery(deps.page));
  },
  head: () => ({
    meta: [
      { title: "Coin history — Ludo Royale admin" },
      { name: "description", content: "All free coin movements." },
      { property: "og:title", content: "Ludo Royale coin history" },
      { property: "og:description", content: "Free coin ledger." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Transactions,
});
function Transactions() {
  const search = Route.useSearch();
  const page = Math.max(1, search.page);
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(adminTransactionsQuery(page));
  return (
    <div>
      <h2 className="text-2xl font-semibold">Coin history</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        Every free coin movement, including admin changes and refunds.
      </p>
      <div className="mt-5 grid gap-2">
        {data.rows.length === 0 ? (
          <p className="rounded-2xl bg-muted p-6">No transactions yet.</p>
        ) : (
          data.rows.map((r) => (
            <div
              key={r.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 rounded-2xl border-2 border-border bg-card p-4"
            >
              <div>
                <p className="font-bold">
                  {r.profiles?.display_name ?? "Player"}{" "}
                  <span className="ml-2 text-sm font-normal text-muted-foreground">
                    {reasonLabel(r.reason)}
                  </span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDateTime(r.created_at)} {r.note ? `· ${r.note}` : ""}
                </p>
              </div>
              <div className="text-right">
                <p className={`font-bold ${r.amount > 0 ? "text-ludo-green" : "text-destructive"}`}>
                  {r.amount > 0 ? "+" : ""}
                  {r.amount}
                </p>
                <p className="text-xs text-muted-foreground">Balance {r.balance_after}</p>
              </div>
            </div>
          ))
        )}
      </div>
      <Pagination
        page={page}
        total={data.total}
        onPage={(next) => void navigate({ search: { page: next } })}
      />
    </div>
  );
}
