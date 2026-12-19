import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { getAdminDepositOrdersFn, cleanupFailedOrdersFn } from "@/lib/mxpay.functions";
import { formatDateTime } from "@/lib/format";

const ordersQuery = queryOptions({
  queryKey: ["admin", "deposit-orders"],
  queryFn: () => getAdminDepositOrdersFn(),
  staleTime: 0,
});

export const Route = createFileRoute("/_authenticated/admin/orders")({
  loader: async ({ context }) => { await context.queryClient.ensureQueryData(ordersQuery); },
  head: () => ({ meta: [
    { title: "Payment orders — Ludo Royale admin" },
    { name: "description", content: "Review payment orders and clear unsuccessful records." },
    { property: "og:title", content: "Payment orders — Ludo Royale admin" },
    { property: "og:description", content: "Review payment orders and clear unsuccessful records." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
  ] }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Orders,
});

function Orders() {
  const { data: orders } = useSuspenseQuery(ordersQuery);
  const qc = useQueryClient();
  const cleanup = useServerFn(cleanupFailedOrdersFn);
  const mutation = useMutation({
    mutationFn: cleanup,
    onSuccess: ({ removed }) => {
      toast.success(`${removed} unsuccessful payment orders removed`);
      void qc.invalidateQueries({ queryKey: ["admin", "deposit-orders"] });
      void qc.invalidateQueries({ queryKey: ["my-deposit-orders"] });
    },
    onError: (error) => toast.error(error.message),
  });
  return <div>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-2xl font-semibold">Payment orders</h2>
      <Button variant="destructive" disabled={mutation.isPending} onClick={() => {
        if (window.confirm("Permanently delete all failed, expired and cancelled payment records? Pending/successful payments and wallet history will not be deleted. This cannot be undone.")) mutation.mutate({});
      }}>{mutation.isPending ? "Cleaning..." : "Clean failed / cancelled orders"}</Button>
    </div>
    <p className="mt-2 text-sm text-muted-foreground">Cleanup removes failed, expired and cancelled payment records, including saved payment links. Pending and successful orders, wallet balances and coin history are preserved. This does not cancel any payment at MXPay.</p>
    <p className="mt-2 text-xs text-muted-foreground">Showing the latest 200 orders. Cleanup also checks older saved order records.</p>
    <div className="mt-5 grid gap-3">
      {orders.length === 0 ? <p className="rounded-2xl bg-muted p-6">No payment orders found.</p> : orders.map((order) => <article key={order.orderId} className="rounded-2xl border-2 border-border bg-card p-4">
        <div className="flex flex-wrap justify-between gap-2"><p className="break-all font-bold">{order.orderId}</p><p className="font-semibold">₹{order.amount} · {order.status}</p></div>
        <p className="mt-2 break-all text-xs text-muted-foreground">Player: {order.userId} · {formatDateTime(order.createdAt)}</p>
      </article>)}
    </div>
  </div>;
}