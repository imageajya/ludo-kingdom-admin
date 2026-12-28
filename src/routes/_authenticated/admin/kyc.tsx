import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { deleteKycFn, getAllKycFn, reviewKycFn } from "@/lib/kyc.functions";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/kyc")({
  head: () => ({
    meta: [{ title: "KYC Verification â€” Ludo2X admin" }],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AdminKycPage,
});

function AdminKycPage() {
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const { data: records, isLoading } = useQuery({
    queryKey: ["admin", "kyc"],
    queryFn: () => getAllKycFn(),
  });

  const reviewMutation = useMutation({
    mutationFn: (input: { userId: string; decision: "APPROVED" | "REJECTED" }) =>
      reviewKycFn({ data: input }),
    onSuccess: (_, vars) => {
      toast.success(vars.decision === "APPROVED" ? "KYC approved" : "KYC rejected");
      void qc.invalidateQueries({ queryKey: ["admin", "kyc"] });
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "Could not update KYC.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (userId: string) => deleteKycFn({ data: { userId } }),
    onSuccess: () => {
      toast.success("KYC deleted");
      void qc.invalidateQueries({ queryKey: ["admin", "kyc"] });
    },
    onError: (e) => {
      toast.error(e instanceof Error ? e.message : "Could not delete KYC.");
    },
  });

  const list = Object.values(records ?? {}).sort(
    (a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime(),
  );

  return (
    <div>
      <h2 className="text-2xl font-semibold">KYC Verification</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Review user KYC details. Users can only place bets and browse after approval.
      </p>

      <div className="mt-5 divide-y-2 divide-border overflow-hidden rounded-2xl border-2 border-border bg-card">
        {isLoading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading KYC submissions...</p>
        ) : list.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No KYC submissions yet.</p>
        ) : (
          list.slice((page - 1) * pageSize, page * pageSize).map((item) => (
            <div key={item.userId} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="space-y-1">
                <p className="font-bold">{item.fullName}</p>
                <p className="text-sm text-muted-foreground">
                  {item.panNumber || item.aadhaarNumber
                    ? `PAN: ${item.panNumber ?? "â€”"} â€¢ Aadhaar: ${item.aadhaarNumber ?? "â€”"}`
                    : `${item.idType}: ${item.idNumber}`}
                </p>
                <p className="text-xs text-muted-foreground">
                  {item.userMobile ? `Mobile: ${item.userMobile}` : `User: ${item.userId}`} â€¢ Submitted{" "}
                  {formatDateTime(item.submittedAt)}
                </p>
                {item.telegramFileIds && item.telegramFileIds.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {item.telegramFileIds.map((fileId, idx) => (
                      <a
                        key={fileId}
                        href={`/api/kyc-photo?fileId=${encodeURIComponent(fileId)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="overflow-hidden rounded-lg border border-border"
                      >
                        <img
                          src={`/api/kyc-photo?fileId=${encodeURIComponent(fileId)}`}
                          alt={`KYC ${idx + 1}`}
                          className="h-16 w-24 object-cover"
                        />
                      </a>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {item.status === "PENDING" ? (
                  <>
                    <Button
                      size="sm"
                      disabled={reviewMutation.isPending || deleteMutation.isPending}
                      onClick={() =>
                        reviewMutation.mutate({ userId: item.userId, decision: "APPROVED" })
                      }
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={reviewMutation.isPending || deleteMutation.isPending}
                      onClick={() =>
                        reviewMutation.mutate({ userId: item.userId, decision: "REJECTED" })
                      }
                    >
                      Reject
                    </Button>
                  </>
                ) : (
                  <>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        item.status === "APPROVED"
                          ? "bg-ludo-green/15 text-ludo-green"
                          : "bg-destructive/15 text-destructive"
                      }`}
                    >
                      {item.status}
                    </span>
                    {item.status === "APPROVED" ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={reviewMutation.isPending || deleteMutation.isPending}
                        onClick={() =>
                          reviewMutation.mutate({ userId: item.userId, decision: "REJECTED" })
                        }
                      >
                        Disapprove
                      </Button>
                    ) : null}
                  </>
                )}
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={reviewMutation.isPending || deleteMutation.isPending}
                  onClick={() => {
                    if (window.confirm(`Delete KYC record for ${item.fullName}?`)) {
                      deleteMutation.mutate(item.userId);
                    }
                  }}
                >
                  Delete
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
      {list.length > pageSize ? (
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
            Page {page} of {Math.ceil(list.length / pageSize)}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page * pageSize >= list.length}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
    </div>
  );
}

