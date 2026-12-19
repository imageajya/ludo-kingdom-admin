import { Link } from "@tanstack/react-router";
import { ArrowDownToLine, ArrowUpFromLine, LockKeyhole } from "lucide-react";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";

export function FundsUnavailable({ kind }: { kind: "Deposit" | "Withdraw" }) {
  const Icon = kind === "Deposit" ? ArrowDownToLine : ArrowUpFromLine;
  return (
    <div className="min-h-screen bg-background">
      <header className="bg-primary px-4 py-4 text-primary-foreground">
        <div className="mx-auto max-w-5xl">
          <Link to="/" aria-label="Ludo Royale home">
            <Logo />
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-lg px-4 py-8">
        <div className="flex items-center gap-3">
          <Icon className="size-7 text-primary" />
          <h1 className="text-3xl font-bold">{kind}</h1>
        </div>
        <section className="mt-6 rounded-2xl border-2 border-border bg-card p-6">
          <p className="inline-flex items-center gap-2 rounded-sm bg-notice px-3 py-2 text-sm font-bold text-notice-foreground">
            <LockKeyhole className="size-4" /> Not available
          </p>
          <h2 className="mt-5 text-xl font-bold">
            {kind === "Deposit"
              ? "Deposits are not available yet"
              : "Withdrawals are not available yet"}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            {kind === "Deposit"
              ? "This page is for information only. You cannot make a payment or purchase coins here."
              : "This page is for information only. You cannot request a withdrawal or cash out coins here."}
          </p>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
            No money will be collected or sent, and your coin balance will not change.
          </p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Button asChild>
              <Link to="/wallet">View wallet</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link to="/">Back to home</Link>
            </Button>
          </div>
        </section>
        <nav aria-label="Funds" className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="outline" asChild>
            <Link to="/deposit">
              <ArrowDownToLine /> Deposit
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to="/withdraw">
              <ArrowUpFromLine /> Withdraw
            </Link>
          </Button>
        </nav>
      </main>
    </div>
  );
}
