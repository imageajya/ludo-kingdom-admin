import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { getAdminWithdrawalsFn, reviewWithdrawalFn } from "@/lib/withdrawals.functions";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/withdrawals")({
  head: () => ({
    meta: [{ title: "Withdrawals — Ludo Royale admin" }],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AdminWithdrawalsPage,
});

function AdminWithdrawalsPage() {
  const qc = useQueryClient();
  const { data: rows, isLoading } = useQuery({
    queryKey: ["admin", "withdrawals"],
    queryFn: () => getAdminWithdrawalsFn(),
  });

  const reviewMutation = useMutation({
    mutationFn: (input: { id: string; decision: "APPROVED" | "REJECTED" }) =>
      reviewWithdrawalFn({ data: input }),
    onSuccess: (_, vars) => {
      toast.success(
        vars.decision === "APPROVED"
          ? "Withdrawal marked as approved"
          : "Withdrawal rejected and coins refunded",
      );
      void qc.invalidateQueries({ queryKey: ["admin", "withdrawals"] });
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "Could not update withdrawal.");
    },
  });

  return (
    <div>
      <h2 className="text-2xl font-semibold">Payout requests</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Approve completed payouts or reject requests to automatically refund coins.
      </p>

      <div className="mt-5 divide-y-2 divide-border overflow-hidden rounded-2xl border-2 border-border bg-card">
        {isLoading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading payout requests...</p>
        ) : (rows ?? []).length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No payout requests yet.</p>
        ) : (
          (rows ?? []).map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="space-y-1">
                <p className="font-bold">
                  {item.id} • {item.amount} coins → ₹{item.netAmount}{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    (Fee: {item.feeAmount} / {item.feePercent}%)
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {item.method === "upi"
                    ? `UPI: ${item.upiId}`
                    : `Bank: ${item.accountHolder} • ${item.accountNumber} • IFSC ${item.ifsc}${item.bankName ? ` (${item.bankName})` : ""}`}
                </p>
                <p className="text-xs text-muted-foreground">
                  User: {item.userId} • {formatDateTime(item.createdAt)}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {item.status === "PENDING" ? (
                  <>
                    <Button
                      size="sm"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate({ id: item.id, decision: "APPROVED" })}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate({ id: item.id, decision: "REJECTED" })}
                    >
                      Reject & Refund
                    </Button>
                  </>
                ) : (
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      item.status === "APPROVED"
                        ? "bg-ludo-green/15 text-ludo-green"
                        : "bg-destructive/15 text-destructive"
                    }`}
                  >
                    {item.status}
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}

