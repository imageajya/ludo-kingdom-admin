import { useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  House,
  LogOut,
  Menu,
  Swords,
  Wallet,
} from "lucide-react";
import type { ReactNode } from "react";

import { Coins } from "@/components/BetStatus";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { supabase } from "@/integrations/supabase/client";
import { meQuery } from "@/lib/queries";

const linkClass =
  "flex flex-col items-center justify-center gap-1 px-2 py-3 text-xs font-bold transition-colors hover:bg-primary-deep data-[status=active]:bg-primary-deep";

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
    <div className="min-h-screen bg-background pb-24">
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-4">
          <Link to="/lobby" className="min-w-0">
            <Logo />
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Open menu"
                className="text-primary-foreground hover:bg-primary-deep hover:text-primary-foreground"
              >
                <Menu />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {me.isAdmin ? (
                <DropdownMenuItem asChild>
                  <Link to="/admin">Admin panel</Link>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem asChild>
                <Link to="/">Recent challenges</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/leaderboard">Rankings</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/deposit">Deposit</Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link to="/withdraw">Withdraw</Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void handleSignOut()}>
                <LogOut /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <p className="bg-notice px-4 py-2 text-center text-sm font-bold text-notice-foreground">
          Play fair · Matches happen in your Ludo app
        </p>
        <div className="flex items-center justify-center bg-wallet-strip px-4 py-2 text-wallet-strip-foreground">
          <Link
            to="/wallet"
            aria-label={`Wallet: ${me.coins} coins`}
            className="flex items-center gap-2 text-sm font-semibold"
            data-testid="wallet-balance"
          >
            Wallet coins: <Coins value={me.coins} />
          </Link>
        </div>
      </header>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 bg-primary pb-[env(safe-area-inset-bottom)] text-primary-foreground"
      >
        <div className="mx-auto grid max-w-5xl grid-cols-5">
          <Link to="/" className={linkClass}>
            <House className="size-5" /> Home
          </Link>
          <Link to="/lobby" className={linkClass}>
            <Swords className="size-5" />
            Bets
          </Link>
          <Link to="/wallet" className={linkClass}>
            <Wallet className="size-5" />
            Wallet
          </Link>
          <Link to="/deposit" className={linkClass}>
            <ArrowDownToLine className="size-5" /> Deposit
          </Link>
          <Link to="/withdraw" className={linkClass}>
            <ArrowUpFromLine className="size-5" /> Withdraw
          </Link>
        </div>
      </nav>
      {me.isBlocked ? (
        <p
          role="alert"
          className="bg-destructive px-4 py-2 text-center text-sm font-semibold text-destructive-foreground"
        >
          Your account is blocked. You cannot create or accept bets.
        </p>
      ) : null}
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );
}
