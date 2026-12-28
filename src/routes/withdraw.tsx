import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, CheckCircle2, Clock, Landmark, Loader2, XCircle } from "lucide-react";
import { toast } from "sonner";

import { AppShell } from "@/components/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  createWithdrawalFn,
  getMyWithdrawalsFn,
  getWalletBreakdownFn,
  getWithdrawalSettingsFn,
} from "@/lib/withdrawals.functions";
import type { WithdrawalMethod } from "@/lib/withdrawals.server";
import { formatDateTime } from "@/lib/format";

export const Route = createFileRoute("/withdraw")({
  head: () => ({
    meta: [
      { title: "Withdraw â€” Ludo2X" },
      {
        name: "description",
        content: "Apply for a payout via UPI or Bank Transfer.",
      },
      { property: "og:title", content: "Withdraw â€” Ludo2X" },
      { property: "og:description", content: "Apply for a payout via UPI or Bank Transfer." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: WithdrawPage,
});

function WithdrawPage() {
  const qc = useQueryClient();
  const [method, setMethod] = useState<WithdrawalMethod>("upi");
  const [amount, setAmount] = useState("100");
  const [upiId, setUpiId] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [ifsc, setIfsc] = useState("");
  const [bankName, setBankName] = useState("");

  const { data: settings } = useQuery({
    queryKey: ["withdrawal-settings"],
    queryFn: () => getWithdrawalSettingsFn(),
  });

  const { data: history } = useQuery({
    queryKey: ["my-withdrawals"],
    queryFn: () => getMyWithdrawalsFn(),
  });

  const { data: breakdown } = useQuery({
    queryKey: ["wallet-breakdown"],
    queryFn: () => getWalletBreakdownFn(),
  });

  const feePercent = settings?.feePercent ?? 0;
  const minWithdraw = settings?.minWithdraw ?? 50;
  const numericAmount = Math.floor(Number(amount) || 0);
  const feeAmount = Math.round((numericAmount * feePercent) / 100);
  const netAmount = Math.max(0, numericAmount - feeAmount);

  const mutation = useMutation({
    mutationFn: () =>
      createWithdrawalFn({
        data: {
          amount: numericAmount,
          method,
          ...(method === "upi"
            ? { upiId }
            : { accountHolder, accountNumber, ifsc: ifsc.toUpperCase(), bankName }),
        },
      }),
    onSuccess: () => {
      toast.success("Withdrawal request submitted");
      setUpiId("");
      setAccountHolder("");
      setAccountNumber("");
      setIfsc("");
      setBankName("");
      void qc.invalidateQueries({ queryKey: ["my-withdrawals"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
      void qc.invalidateQueries({ queryKey: ["transactions"] });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not submit withdrawal.");
    },
  });

  return (
    <AppShell>
      <div className="mx-auto max-w-2xl">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">Withdraw</h1>
        <Button variant="outline" size="sm" asChild>
          <Link to="/wallet">Back to wallet</Link>
        </Button>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Instant UPI deposits Â· Bank &amp; UPI withdrawals. Minimum withdrawal: {minWithdraw} coins.
      </p>
      <div className="mt-4 rounded-2xl border-2 border-border bg-card p-4 text-sm">
        Withdrawable Wallet:{" "}
        <strong className="text-ludo-green">{breakdown?.withdrawableWallet ?? 0} coins</strong>
      </div>

      <form
        className="mt-6 space-y-5 rounded-3xl border-2 border-border bg-card p-6"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <div>
          <Label className="text-sm font-semibold">Payout method</Label>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant={method === "upi" ? "default" : "outline"}
              onClick={() => setMethod("upi")}
            >
              <Banknote className="mr-2 size-4" />
              UPI
            </Button>
            <Button
              type="button"
              variant={method === "bank" ? "default" : "outline"}
              onClick={() => setMethod("bank")}
            >
              <Landmark className="mr-2 size-4" />
              Bank Transfer
            </Button>
          </div>
        </div>

        <div>
          <Label htmlFor="withdraw-amount">Amount (Coins / INR)</Label>
          <Input
            id="withdraw-amount"
            type="number"
            min={minWithdraw}
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            className="mt-1.5"
          />
          {numericAmount > 0 ? (
            <p className="mt-1.5 text-xs text-muted-foreground">
              {feePercent > 0
                ? `Platform fee (${feePercent}%): ${feeAmount} coins â€¢ You receive: â‚¹${netAmount}`
                : `No fee â€¢ You receive: â‚¹${netAmount}`}
            </p>
          ) : null}
        </div>

        {method === "upi" ? (
          <div>
            <Label htmlFor="upi-id">UPI ID</Label>
            <Input
              id="upi-id"
              value={upiId}
              onChange={(e) => setUpiId(e.target.value)}
              placeholder="yourname@upi"
              required
              className="mt-1.5"
            />
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Label htmlFor="acc-holder">Account holder name</Label>
              <Input
                id="acc-holder"
                value={accountHolder}
                onChange={(e) => setAccountHolder(e.target.value)}
                placeholder="Full name as per bank"
                required
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="acc-number">Account number</Label>
              <Input
                id="acc-number"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value)}
                placeholder="Account number"
                required
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="acc-ifsc">IFSC code</Label>
              <Input
                id="acc-ifsc"
                value={ifsc}
                onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                placeholder="e.g. SBIN0001234"
                required
                className="mt-1.5"
              />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="bank-name">Bank name (optional)</Label>
              <Input
                id="bank-name"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                placeholder="e.g. State Bank of India"
                className="mt-1.5"
              />
            </div>
          </div>
        )}

        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Submitting...
            </>
          ) : (
            `Request â‚¹${netAmount} payout`
          )}
        </Button>
      </form>

      <h2 className="mt-8 text-2xl font-semibold">Your payout requests</h2>
      <div className="mt-4 divide-y-2 divide-border overflow-hidden rounded-2xl border-2 border-border bg-card">
        {(history ?? []).length === 0 ? (
          <p className="p-6 text-sm text-muted-foreground">No withdrawal requests yet.</p>
        ) : (
          (history ?? []).map((item) => (
            <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <p className="font-bold">
                  {item.amount} coins â†’ â‚¹{item.netAmount} ({item.method.toUpperCase()})
                </p>
                <p className="text-xs text-muted-foreground">
                  {item.method === "upi" ? item.upiId : `${item.accountHolder} â€¢ ${item.accountNumber} (${item.ifsc})`}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(item.createdAt)}</p>
                {item.status === "REJECTED" && item.adminNote ? (
                  <p className="mt-1 text-xs font-medium text-destructive">
                    Reason: {item.adminNote}
                  </p>
                ) : null}
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                  item.status === "APPROVED"
                    ? "bg-ludo-green/15 text-ludo-green"
                    : item.status === "REJECTED"
                      ? "bg-destructive/15 text-destructive"
                      : "bg-amber-500/15 text-amber-600"
                }`}
              >
                {item.status === "APPROVED" ? (
                  <CheckCircle2 className="size-3.5" />
                ) : item.status === "REJECTED" ? (
                  <XCircle className="size-3.5" />
                ) : (
                  <Clock className="size-3.5" />
                )}
                {item.status === "APPROVED" ? "SUCCESS" : item.status}
              </span>
            </div>
          ))
        )}
      </div>
      </div>
    </AppShell>
  );
}
