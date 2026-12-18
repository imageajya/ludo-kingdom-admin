import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import type { ReactNode } from "react";

import { Coins } from "@/components/BetStatus";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { meQuery } from "@/lib/queries";

const linkClass =
  "rounded-full px-3 py-1.5 text-sm font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground data-[status=active]:bg-primary data-[status=active]:text-primary-foreground";

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me } = useSuspenseQuery(meQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b-2 border-border bg-card/95 backdrop-blur-sm">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <Link to="/lobby" className="min-w-0">
            <Logo />
          </Link>
          <div className="flex shrink-0 items-center gap-2">
            <Link
              to="/wallet"
              aria-label={`Wallet: ${me.coins} coins`}
              className="rounded-full border-2 border-border bg-background px-3 py-1.5"
              data-testid="wallet-balance"
            >
              <Coins value={me.coins} />
            </Link>
            <Button variant="ghost" size="icon" onClick={handleSignOut} aria-label="Sign out">
              <LogOut />
            </Button>
          </div>
        </div>
        <nav aria-label="Main" className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-3">
          <Link to="/lobby" className={linkClass}>
            Bets
          </Link>
          <Link to="/wallet" className={linkClass}>
            Wallet
          </Link>
          <Link to="/leaderboard" className={linkClass}>
            Leaderboard
          </Link>
          {me.isAdmin ? (
            <Link to="/admin" className={linkClass}>
              Admin
            </Link>
          ) : null}
        </nav>
      </header>
      {me.isBlocked ? (
        <p
          role="alert"
          className="bg-destructive px-4 py-2 text-center text-sm font-semibold text-destructive-foreground"
        >
          Your account is blocked. You cannot create or accept bets.
        </p>
      ) : null}
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
