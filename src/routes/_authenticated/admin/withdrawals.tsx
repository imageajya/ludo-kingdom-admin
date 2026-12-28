import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { getAdminWithdrawalsFn } from "@/lib/withdrawals.functions";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/withdrawals")({
  head: () => ({
    meta: [{ title: "Withdrawals â€” Ludo2X admin" }],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AdminWithdrawalsPage,
});

function AdminWithdrawalsPage() {
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const { data: rows, isLoading } = useQuery({
    queryKey: ["admin", "withdrawals"],
    queryFn: () => getAdminWithdrawalsFn(),
  });

  return (
    <div>
      <h2 className="text-2xl font-semibold">Payout requests</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Click a request to review it. Opening a pending request moves it to Processing.
      </p>

      <div className="mt-5 divide-y-2 divide-border overflow-hidden rounded-2xl border-2 border-border bg-card">
        {isLoading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading payout requests...</p>
        ) : (rows ?? []).length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No payout requests yet.</p>
        ) : (
          (rows ?? []).slice((page - 1) * pageSize, page * pageSize).map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="space-y-1">
                <p className="font-bold">
                  {item.id} â€¢ {item.amount} coins â†’ â‚¹{item.netAmount}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    (Fee: {item.feeAmount} / {item.feePercent}%)
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {item.method === "upi"
                    ? `UPI: ${item.upiId}`
                    : `Bank: ${item.accountHolder} â€¢ ${item.accountNumber} â€¢ IFSC ${item.ifsc}${item.bankName ? ` (${item.bankName})` : ""}`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {item.userMobile ? `Mobile: ${item.userMobile}` : `User: ${item.userId}`} â€¢{" "}
                  {formatDateTime(item.createdAt)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    item.status === "APPROVED"
                      ? "bg-ludo-green/15 text-ludo-green"
                      : item.status === "REJECTED"
                        ? "bg-destructive/15 text-destructive"
                        : "bg-amber-500/15 text-amber-600"
                  }`}
                >
                  {item.status === "APPROVED" ? "SUCCESS" : item.status}
                </span>
                <Button size="sm" variant="outline" asChild>
                  <Link
                    to="/admin/withdrawals/$withdrawalId"
                    params={{ withdrawalId: item.id }}
                  >
                    {item.status === "PENDING" || item.status === "PROCESSING" ? "Review" : "View"}
                  </Link>
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
      {(rows ?? []).length > pageSize ? (
        <div className="mt-4 flex items-center justify-between text-sm">
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            Previous
          </Button>
          <span className="text-muted-foreground">
            Page {page} of {Math.ceil((rows ?? []).length / pageSize)}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page * pageSize >= (rows ?? []).length}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
    </div>
  );
}
