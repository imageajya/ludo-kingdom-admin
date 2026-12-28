import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { openWithdrawalFn, reviewWithdrawalFn } from "@/lib/withdrawals.functions";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/withdrawals_/$withdrawalId")({
  head: () => ({
    meta: [{ title: "Review Withdrawal â€” Ludo2X admin" }],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AdminWithdrawalDetailPage,
});

function AdminWithdrawalDetailPage() {
  const { withdrawalId } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [reason, setReason] = useState("");

  const { data: item, isLoading } = useQuery({
    queryKey: ["admin", "withdrawal", withdrawalId],
    queryFn: () => openWithdrawalFn({ data: { id: withdrawalId } }),
  });

  const reviewMutation = useMutation({
    mutationFn: (input: { decision: "APPROVED" | "REJECTED"; adminNote?: string }) =>
      reviewWithdrawalFn({
        data: { id: withdrawalId, decision: input.decision, adminNote: input.adminNote },
      }),
    onSuccess: (_, vars) => {
      toast.success(
        vars.decision === "APPROVED"
          ? "Withdrawal approved (Success)"
          : "Withdrawal rejected & coins refunded",
      );
      void qc.invalidateQueries({ queryKey: ["admin", "withdrawals"] });
      void qc.invalidateQueries({ queryKey: ["admin", "withdrawal", withdrawalId] });
      void navigate({ to: "/admin/withdrawals" });
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "Could not update withdrawal.");
    },
  });

  if (isLoading) {
    return <p className="p-6 text-sm text-muted-foreground">Opening withdrawal request...</p>;
  }

  if (!item) {
    return <p className="p-6 text-sm text-destructive">Withdrawal request not found.</p>;
  }

  const canReview = item.status === "PENDING" || item.status === "PROCESSING";

  return (
    <div className="mx-auto max-w-2xl">
      <Button variant="outline" size="sm" asChild>
        <Link to="/admin/withdrawals">
          <ArrowLeft className="mr-1.5 size-4" />
          Back to withdrawals
        </Link>
      </Button>

      <div className="mt-5 space-y-4 rounded-3xl border-2 border-border bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-2xl font-semibold">{item.id}</h2>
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
        </div>

        <div className="grid gap-2 text-sm">
          <p>
            Amount: <strong>{item.amount} coins</strong> (Fee: {item.feeAmount} / {item.feePercent}%)
            â†’ Net Payout: <strong className="text-ludo-green">â‚¹{item.netAmount}</strong>
          </p>
          <p>
            Method: <strong>{item.method.toUpperCase()}</strong>
          </p>
          {item.method === "upi" ? (
            <p>
              UPI ID: <strong>{item.upiId}</strong>
            </p>
          ) : (
            <p>
              Bank: <strong>{item.accountHolder}</strong> â€¢ {item.accountNumber} â€¢ IFSC{" "}
              <strong>{item.ifsc}</strong>
              {item.bankName ? ` (${item.bankName})` : ""}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            {item.userMobile ? `Mobile: ${item.userMobile}` : `User ID: ${item.userId}`} â€¢
            Requested: {formatDateTime(item.createdAt)}
          </p>
          {item.adminNote ? (
            <p className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive">
              Rejection Reason: {item.adminNote}
            </p>
          ) : null}
        </div>

        {canReview ? (
          <div className="space-y-4 border-t border-border pt-4">
            <Button
              className="w-full"
              disabled={reviewMutation.isPending}
              onClick={() => reviewMutation.mutate({ decision: "APPROVED" })}
            >
              Approve &amp; Mark Success
            </Button>

            <form
              className="space-y-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (!reason.trim()) {
                  toast.error("Please enter a rejection reason.");
                  return;
                }
                reviewMutation.mutate({ decision: "REJECTED", adminNote: reason.trim() });
              }}
            >
              <Label htmlFor="reject-reason">Rejection Reason (shown to user)</Label>
              <Input
                id="reject-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Invalid UPI ID or bank details"
                required
              />
              <Button
                type="submit"
                variant="destructive"
                className="w-full"
                disabled={reviewMutation.isPending}
              >
                Reject &amp; Refund Coins
              </Button>
            </form>
          </div>
        ) : null}
      </div>
    </div>
  );
}
