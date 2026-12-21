import { useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Link, Navigate, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  House,
  LogOut,
  Menu,
  Swords,
  Wallet,
} from "lucide-react";
import { useEffect, type ReactNode } from "react";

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
import { ADMIN_PERMISSIONS, ALL_ADMIN_PERMISSIONS } from "@/lib/admin-permissions";
import { getMyAdminPermissionsFn } from "@/lib/admin-permissions.functions";
import { getMyKycFn } from "@/lib/kyc.functions";
import { claimReferralFn } from "@/lib/referrals.functions";
import { meQuery } from "@/lib/queries";

const linkClass =
  "flex flex-col items-center justify-center gap-1 px-2 py-3 text-xs font-bold transition-colors hover:bg-primary-deep data-[status=active]:bg-primary-deep";

export function AppShell({ children }: { children: ReactNode }) {
  const { data: me } = useSuspenseQuery(meQuery);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isAdminRoute = pathname.startsWith("/admin");

  useEffect(() => {
    const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
    const lastActive = Number(localStorage.getItem("ludo_last_active") || "0");
    if (lastActive > 0 && Date.now() - lastActive > sevenDaysMs) {
      localStorage.removeItem("ludo_last_active");
      void handleSignOut();
      return;
    }
    localStorage.setItem("ludo_last_active", String(Date.now()));

    const ref = localStorage.getItem("ludo_ref");
    if (ref && ref !== me.id) {
      localStorage.removeItem("ludo_ref");
      void claimReferralFn({ data: { referrerId: ref } }).catch(() => {});
    }
  }, [me.id]);

  const { data: kyc, isLoading: kycLoading } = useQuery({
    queryKey: ["my-kyc"],
    queryFn: () => getMyKycFn(),
    enabled: !me.isAdmin && !isAdminRoute,
  });

  const { data: myAdminPerms } = useQuery({
    queryKey: ["my-admin-permissions"],
    queryFn: () => getMyAdminPermissionsFn(),
    enabled: me.isAdmin && isAdminRoute,
  });
  const allowedPerms = myAdminPerms ?? ALL_ADMIN_PERMISSIONS;

  if (!me.isAdmin && !isAdminRoute && !kycLoading && kyc?.status !== "APPROVED" && pathname !== "/kyc") {
    return <Navigate to="/kyc" replace />;
  }

  async function handleSignOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  if (isAdminRoute) {
    return (
      <div className="min-h-screen bg-background">
        <header className="border-b-2 border-border bg-card">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
            <div className="flex items-center gap-3">
              <Link to="/admin" className="text-xl font-bold tracking-tight">
                Ludo Royale <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs text-primary-foreground">Admin</span>
              </Link>
            </div>
            <nav aria-label="Admin" className="flex flex-wrap items-center gap-1">
              {ADMIN_PERMISSIONS.filter((item) => allowedPerms.includes(item.key)).map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  activeOptions={{ exact: true }}
                  className="rounded-full px-3 py-1.5 text-sm font-bold hover:bg-accent data-[status=active]:bg-primary data-[status=active]:text-primary-foreground"
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" asChild>
                <Link to="/lobby">Player view</Link>
              </Button>
              <Button variant="ghost" size="sm" onClick={handleSignOut}>
                <LogOut className="mr-1.5 size-4" />
                Sign out
              </Button>
            </div>
          </div>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
      </div>
    );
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
                <Link to="/profile">Your profile</Link>
              </DropdownMenuItem>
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
