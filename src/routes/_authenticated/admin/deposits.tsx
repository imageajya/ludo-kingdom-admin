import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import {
  getAdminDepositOrdersFn,
  manualApproveDepositFn,
  manualRejectDepositFn,
} from "@/lib/mxpay.functions";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/_authenticated/admin/deposits")({
  head: () => ({
    meta: [{ title: "Deposit Requests — Ludo Royale admin" }],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: AdminDepositsPage,
});

function AdminDepositsPage() {
  const qc = useQueryClient();
  const [utrByOrder, setUtrByOrder] = useState<Record<string, string>>({});
  const [reasonByOrder, setReasonByOrder] = useState<Record<string, string>>({});
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const { data: rows, isLoading } = useQuery({
    queryKey: ["admin", "deposit-orders"],
    queryFn: () => getAdminDepositOrdersFn(),
  });

  const cleanSearch = search.trim().toLowerCase();
  const filteredRows = (rows ?? []).filter((o) => {
    if (!cleanSearch) return true;
    return (
      o.orderId.toLowerCase().includes(cleanSearch) ||
      (o.utr ?? "").toLowerCase().includes(cleanSearch) ||
      (o.userMobile ?? "").toLowerCase().includes(cleanSearch)
    );
  });

  const approveMutation = useMutation({
    mutationFn: (input: { orderId: string; utr: string }) =>
      manualApproveDepositFn({ data: input }),
    onSuccess: () => {
      toast.success("Deposit manually approved & coins credited");
      void qc.invalidateQueries({ queryKey: ["admin", "deposit-orders"] });
      void qc.invalidateQueries({ queryKey: ["admin", "today-payments"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not approve deposit."),
  });

  const rejectMutation = useMutation({
    mutationFn: (input: { orderId: string; reason: string }) =>
      manualRejectDepositFn({ data: input }),
    onSuccess: () => {
      toast.success("Deposit rejected");
      void qc.invalidateQueries({ queryKey: ["admin", "deposit-orders"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not reject deposit."),
  });

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">Deposit Requests</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            All UPI deposit requests. Enter a UTR number to manually approve a pending request
            (prevents duplicate credit from webhook).
          </p>
        </div>
        <Input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Search by UTR, Order ID, or Mobile"
          className="w-64"
        />
      </div>

      <div className="mt-5 divide-y-2 divide-border overflow-hidden rounded-2xl border-2 border-border bg-card">
        {isLoading ? (
          <p className="p-6 text-sm text-muted-foreground">Loading deposit requests...</p>
        ) : filteredRows.length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No deposit requests found.</p>
        ) : (
          filteredRows.slice((page - 1) * pageSize, page * pageSize).map((order) => (
            <div key={order.orderId} className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="space-y-1">
                <p className="font-bold">
                  {order.orderId} • ₹{order.amount}
                </p>
                <p className="text-xs text-muted-foreground">
                  {order.userMobile ? `Mobile: ${order.userMobile}` : `User: ${order.userId}`} •{" "}
                  {formatDateTime(order.createdAt)}
                  {order.utr ? ` • UTR: ${order.utr}` : ""}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {order.status !== "TXN_SUCCESS" ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <form
                      className="flex items-center gap-2"
                      onSubmit={(e) => {
                        e.preventDefault();
                        const utr = (utrByOrder[order.orderId] ?? "").trim();
                        if (!utr) {
                          toast.error("Please enter UTR number.");
                          return;
                        }
                        approveMutation.mutate({ orderId: order.orderId, utr });
                      }}
                    >
                      <Input
                        value={utrByOrder[order.orderId] ?? ""}
                        onChange={(e) =>
                          setUtrByOrder((prev) => ({ ...prev, [order.orderId]: e.target.value }))
                        }
                        placeholder="12-digit UTR"
                        minLength={12}
                        maxLength={12}
                        className="w-36"
                        required
                      />
                      <Button
                        type="submit"
                        size="sm"
                        disabled={approveMutation.isPending || rejectMutation.isPending}
                      >
                        Approve
                      </Button>
                    </form>
                    {order.status !== "FAILED" ? (
                      <form
                        className="flex items-center gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const reason = (reasonByOrder[order.orderId] ?? "").trim();
                          if (!reason) {
                            toast.error("Please enter rejection reason.");
                            return;
                          }
                          rejectMutation.mutate({ orderId: order.orderId, reason });
                        }}
                      >
                        <Input
                          value={reasonByOrder[order.orderId] ?? ""}
                          onChange={(e) =>
                            setReasonByOrder((prev) => ({
                              ...prev,
                              [order.orderId]: e.target.value,
                            }))
                          }
                          placeholder="Reject reason"
                          className="w-36"
                          required
                        />
                        <Button
                          type="submit"
                          size="sm"
                          variant="destructive"
                          disabled={approveMutation.isPending || rejectMutation.isPending}
                        >
                          Reject
                        </Button>
                      </form>
                    ) : (
                      <span className="rounded-full bg-destructive/15 px-3 py-1 text-xs font-bold text-destructive">
                        FAILED
                      </span>
                    )}
                  </div>
                ) : (
                  <span className="rounded-full bg-ludo-green/15 px-3 py-1 text-xs font-bold text-ludo-green">
                    SUCCESS
                  </span>
                )}
              </div>
            </div>
          ))
        )}
      </div>
      {filteredRows.length > pageSize ? (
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
            Page {page} of {Math.ceil(filteredRows.length / pageSize)}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page * pageSize >= filteredRows.length}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
    </div>
  );
}

