import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Wallet } from "lucide-react";
import { Coins } from "@/components/BetStatus";
import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { getMyDepositOrdersFn } from "@/lib/mxpay.functions";
import { getMyWithdrawalsFn, getWalletBreakdownFn } from "@/lib/withdrawals.functions";
import { meQuery, myTransactionsQuery } from "@/lib/queries";
import { formatDateTime, reasonLabel } from "@/lib/format";
export const Route = createFileRoute("/_authenticated/wallet")({
  loader: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    await context.queryClient.ensureQueryData(myTransactionsQuery(me.id));
  },
  head: () => ({
    meta: [
      { title: "Wallet — Ludo Royale" },
      { name: "description", content: "Your wallet balance and transaction history." },
      { property: "og:title", content: "Ludo Royale wallet" },
      { property: "og:description", content: "Your wallet balance." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: WalletPage,
});
function WalletPage() {
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<"deposit" | "withdraw" | "winloss" | "other">("deposit");
  const pageSize = 20;
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: rows } = useSuspenseQuery(myTransactionsQuery(me.id));
  const { data: depositOrders } = useQuery({
    queryKey: ["my-deposit-orders"],
    queryFn: () => getMyDepositOrdersFn(),
  });
  const { data: breakdown } = useQuery({
    queryKey: ["wallet-breakdown"],
    queryFn: () => getWalletBreakdownFn(),
  });
  const { data: withdrawals } = useQuery({
    queryKey: ["my-withdrawals"],
    queryFn: () => getMyWithdrawalsFn(),
  });
  const withdrawableWallet = Math.min(me.coins, breakdown?.withdrawableWallet ?? 0);
  const depositWallet = Math.max(0, me.coins - withdrawableWallet);

  const winLossRows = (rows ?? []).filter((r) =>
    ["bet_won", "bet_placed", "bet_refund", "bet_refunded"].includes(r.reason),
  );
  const otherRows = (rows ?? []).filter(
    (r) => !["bet_won", "bet_placed", "bet_refund", "bet_refunded"].includes(r.reason),
  );
  const activeTotal =
    tab === "deposit"
      ? (depositOrders ?? []).length
      : tab === "withdraw"
        ? (withdrawals ?? []).length
        : tab === "winloss"
          ? winLossRows.length
          : otherRows.length;

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-4xl font-semibold">Your wallet</h1>
      <div className="mt-6 rounded-3xl bg-primary p-8 text-primary-foreground shadow-pop">
        <Wallet className="size-7" />
        <p className="mt-5 text-sm">Total coins</p>
        <Coins value={me.coins} className="mt-2 text-5xl font-display" />
        <div className="mt-5 grid grid-cols-2 gap-3 rounded-2xl bg-black/15 p-4">
          <div>
            <p className="text-xs opacity-80">Deposit Wallet</p>
            <Coins value={depositWallet} className="mt-1 text-xl font-bold" />
          </div>
          <div>
            <p className="text-xs opacity-80">Withdrawable Wallet</p>
            <Coins value={withdrawableWallet} className="mt-1 text-xl font-bold" />
          </div>
        </div>
        <p className="mt-4 text-xs opacity-80">
          Coins held in challenges are not included in this balance.
        </p>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Button asChild>
          <Link to="/deposit">Deposit</Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/withdraw">Withdraw</Link>
        </Button>
      </div>
      <p className="mt-5 rounded-2xl border-2 border-border bg-card p-4 text-sm text-muted-foreground">
        Coins are free and have no cash value. Need more? Ask an admin. There are no deposits or
        withdrawals.
      </p>
      <div className="mt-8 flex flex-wrap gap-2">
        <Button
          type="button"
          variant={tab === "deposit" ? "default" : "outline"}
          onClick={() => {
            setTab("deposit");
            setPage(1);
          }}
        >
          Deposit
        </Button>
        <Button
          type="button"
          variant={tab === "withdraw" ? "default" : "outline"}
          onClick={() => {
            setTab("withdraw");
            setPage(1);
          }}
        >
          Withdraw
        </Button>
        <Button
          type="button"
          variant={tab === "winloss" ? "default" : "outline"}
          onClick={() => {
            setTab("winloss");
            setPage(1);
          }}
        >
          Win &amp; Loss
        </Button>
        <Button
          type="button"
          variant={tab === "other" ? "default" : "outline"}
          onClick={() => {
            setTab("other");
            setPage(1);
          }}
        >
          Other
        </Button>
      </div>

      {tab === "deposit" ? (
        <div className="mt-4 divide-y-2 divide-border overflow-hidden rounded-2xl border-2 border-border bg-card">
          {(depositOrders ?? []).length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No deposit requests yet.</p>
          ) : (
            (depositOrders ?? []).slice((page - 1) * pageSize, page * pageSize).map((order) => (
              <div key={order.orderId} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-bold">Deposit • ₹{order.amount}</p>
                  <p className="text-xs text-muted-foreground">
                    {order.orderId}
                    {order.utr ? ` • UTR: ${order.utr}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    order.status === "TXN_SUCCESS"
                      ? "bg-ludo-green/15 text-ludo-green"
                      : order.status === "PENDING"
                        ? "bg-amber-500/15 text-amber-600"
                        : "bg-destructive/15 text-destructive"
                  }`}
                >
                  {order.status === "TXN_SUCCESS" ? "SUCCESS" : order.status}
                </span>
              </div>
            ))
          )}
        </div>
      ) : tab === "withdraw" ? (
        <div className="mt-4 divide-y-2 divide-border overflow-hidden rounded-2xl border-2 border-border bg-card">
          {(withdrawals ?? []).length === 0 ? (
            <p className="p-6 text-sm text-muted-foreground">No withdrawal requests yet.</p>
          ) : (
            (withdrawals ?? []).slice((page - 1) * pageSize, page * pageSize).map((w) => (
              <div key={w.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="font-bold">
                    {w.amount} coins → ₹{w.netAmount} ({w.method.toUpperCase()})
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {w.method === "upi" ? w.upiId : `${w.accountHolder} • ${w.accountNumber} (${w.ifsc})`}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(w.createdAt)}</p>
                  {w.status === "REJECTED" && w.adminNote ? (
                    <p className="mt-1 text-xs font-medium text-destructive">Reason: {w.adminNote}</p>
                  ) : null}
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    w.status === "APPROVED"
                      ? "bg-ludo-green/15 text-ludo-green"
                      : w.status === "REJECTED"
                        ? "bg-destructive/15 text-destructive"
                        : "bg-amber-500/15 text-amber-600"
                  }`}
                >
                  {w.status === "APPROVED" ? "SUCCESS" : w.status}
                </span>
              </div>
            ))
          )}
        </div>
      ) : tab === "winloss" ? (
        <div className="mt-4 divide-y-2 divide-border overflow-hidden rounded-2xl border-2 border-border bg-card">
          {(() => {
            const winLossRows = (rows ?? []).filter((r) =>
              ["bet_won", "bet_placed", "bet_refunded"].includes(r.reason),
            );
            return winLossRows.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No win or loss movements yet.</p>
            ) : (
              winLossRows.slice((page - 1) * pageSize, page * pageSize).map((r) => (
                <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 p-4">
                  <div>
                    <p className="font-bold">{reasonLabel(r.reason)}</p>
                    {r.note ? <p className="text-sm text-muted-foreground">{r.note}</p> : null}
                    <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(r.created_at)}</p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`font-bold tabular-nums ${r.amount > 0 ? "text-ludo-green" : "text-destructive"}`}
                    >
                      {r.amount > 0 ? "+" : ""}
                      {r.amount}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">Balance {r.balance_after}</p>
                  </div>
                </div>
              ))
            );
          })()}
        </div>
      ) : (
        <div className="mt-4 divide-y-2 divide-border overflow-hidden rounded-2xl border-2 border-border bg-card">
          {(() => {
            const otherRows = (rows ?? []).filter(
              (r) => !["bet_won", "bet_placed", "bet_refunded"].includes(r.reason),
            );
            return otherRows.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">No other transactions yet.</p>
            ) : (
              otherRows.slice((page - 1) * pageSize, page * pageSize).map((r) => (
                <div key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 p-4">
                  <div>
                    <p className="font-bold">{reasonLabel(r.reason)}</p>
                    {r.note ? <p className="text-sm text-muted-foreground">{r.note}</p> : null}
                    <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(r.created_at)}</p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`font-bold tabular-nums ${r.amount > 0 ? "text-ludo-green" : "text-destructive"}`}
                    >
                      {r.amount > 0 ? "+" : ""}
                      {r.amount}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">Balance {r.balance_after}</p>
                  </div>
                </div>
              ))
            );
          })()}
        </div>
      )}
      {activeTotal > pageSize ? (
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
            Page {page} of {Math.ceil(activeTotal / pageSize)}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={page * pageSize >= activeTotal}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </Button>
        </div>
      ) : null}
    </div>
  );
}
