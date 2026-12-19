import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Coins as CoinsIcon, ExternalLink, Loader2, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createCoinOrderFn, getCoinOrderStatusFn } from "@/lib/mxpay.functions";
import type { MxPayTxnStatus } from "@/lib/mxpay.server";

const PRESET_AMOUNTS = [50, 100, 250, 500, 1000];

export const Route = createFileRoute("/deposit")({
  head: () => ({
    meta: [
      { title: "Buy Coins — Ludo Royale" },
      {
        name: "description",
        content: "Buy Ludo Royale coins instantly via UPI.",
      },
      { property: "og:title", content: "Buy Coins — Ludo Royale" },
      { property: "og:description", content: "Buy Ludo Royale coins instantly via UPI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: DepositPage,
});

interface ActiveOrder {
  orderId: string;
  amount: number;
  paymentUrl: string;
  expiresAt: string;
  status: MxPayTxnStatus;
  utr?: string | undefined;
}

function DepositPage() {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState<string>("100");
  const [mobile, setMobile] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [order, setOrder] = useState<ActiveOrder | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get("order_id");
    if (orderId && !order) {
      setOrder({
        orderId,
        amount: 0,
        paymentUrl: "",
        expiresAt: "",
        status: "PENDING",
      });
    }
  }, [order]);

  useEffect(() => {
    if (!order || order.status !== "PENDING") return;

    const interval = setInterval(async () => {
      try {
        const res = await getCoinOrderStatusFn({ data: { orderId: order.orderId } });
        if (res.status !== "PENDING") {
          setOrder((prev) => (prev ? { ...prev, status: res.status, utr: res.utr } : null));
          if (res.status === "TXN_SUCCESS") {
            await queryClient.invalidateQueries({ queryKey: ["me"] });
            await queryClient.invalidateQueries({ queryKey: ["transactions"] });
          }
        }
      } catch {
        // Keep polling on transient network errors
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [order, queryClient]);

  async function handleCreateOrder(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount < 10) {
      setError("Minimum coin purchase is ₹10.");
      return;
    }

    setSubmitting(true);
    try {
      const created = await createCoinOrderFn({
        data: {
          amount: numericAmount,
          customerMobile: mobile.trim() || undefined,
          origin: window.location.origin,
        },
      });
      setOrder({
        orderId: created.orderId,
        amount: created.amount,
        paymentUrl: created.paymentUrl,
        expiresAt: created.expiresAt,
        status: "PENDING",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start payment.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-xl">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">Buy Coins</h1>
        <Button variant="outline" size="sm" asChild>
          <Link to="/wallet">Back to wallet</Link>
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        1 INR = 1 Coin. Pay securely with UPI; coins are credited automatically once payment succeeds.
      </p>
      <p className="mt-3 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
        Important: Deposits are only allowed from a bank/UPI account matching your KYC name. Depositing from another name may result in account block or suspension by admin.
      </p>

      {!order ? (
        <form onSubmit={handleCreateOrder} className="mt-6 space-y-5 rounded-3xl border-2 border-border bg-card p-6">
          <div>
            <Label className="text-sm font-semibold">Quick select</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESET_AMOUNTS.map((preset) => (
                <Button
                  key={preset}
                  type="button"
                  variant={Number(amount) === preset ? "default" : "outline"}
                  size="sm"
                  onClick={() => setAmount(String(preset))}
                >
                  <CoinsIcon className="mr-1.5 size-4" />
                  {preset}
                </Button>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor="coin-amount">Amount (INR / Coins)</Label>
            <Input
              id="coin-amount"
              type="number"
              min={10}
              max={50000}
              step="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Enter amount (min ₹10)"
              className="mt-1.5"
              required
            />
          </div>

          <div>
            <Label htmlFor="customer-mobile">Mobile number (optional)</Label>
            <Input
              id="customer-mobile"
              type="tel"
              maxLength={10}
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
              placeholder="10-digit mobile number"
              className="mt-1.5"
            />
          </div>

          {error ? (
            <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          <Button type="submit" className="w-full" disabled={submitting}>
            {submitting ? (
              <>
                <Loader2 className="mr-2 size-4 animate-spin" />
                Creating UPI link...
              </>
            ) : (
              `Pay ₹${amount || 0} via UPI`
            )}
          </Button>
        </form>
      ) : (
        <div className="mt-6 space-y-5 rounded-3xl border-2 border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Order {order.orderId}</span>
            {order.status === "PENDING" ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-600">
                <Clock className="size-4 animate-pulse" />
                Awaiting payment
              </span>
            ) : order.status === "TXN_SUCCESS" ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ludo-green">
                <CheckCircle2 className="size-4" />
                Payment successful
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-destructive">
                <XCircle className="size-4" />
                {order.status}
              </span>
            )}
          </div>

          {order.status === "PENDING" ? (
            <>
              <p className="text-sm text-muted-foreground">
                Complete your UPI payment using the link below. This page will update automatically once your payment is confirmed.
              </p>
              {order.paymentUrl ? (
                <Button asChild className="w-full">
                  <a href={order.paymentUrl} target="_blank" rel="noopener noreferrer">
                    Open UPI Payment
                    <ExternalLink className="ml-2 size-4" />
                  </a>
                </Button>
              ) : null}
            </>
          ) : order.status === "TXN_SUCCESS" ? (
            <div className="space-y-3">
              <p className="text-sm">
                Coins have been credited to your wallet!
                {order.utr ? ` (UTR: ${order.utr})` : ""}
              </p>
              <Button asChild className="w-full">
                <Link to="/wallet">Go to Wallet</Link>
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                This payment link is {order.status.toLowerCase()}. You can start a new payment anytime.
              </p>
              <Button type="button" className="w-full" onClick={() => setOrder(null)}>
                Try again
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
