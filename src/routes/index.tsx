import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  ArrowRight,
  ArrowDownToLine,
  ArrowUpFromLine,
  House,
  Menu,
  Swords,
  Wallet,
  ShieldCheck,
} from "lucide-react";

import { Logo } from "@/components/Logo";
import { RecentChallenges } from "@/components/RecentChallenges";
import { FairPlayNotice } from "@/components/FairPlayNotice";
import { recentChallengesQuery, publicContactQuery } from "@/lib/queries";
import { supabase } from "@/integrations/supabase/client";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ludo Royale — Your next rival awaits" },
      {
        name: "description",
        content:
          "Find a rival for a 1v1 Ludo match. Create a challenge, share your room code and compete for real money.",
      },
      { property: "og:title", content: "Ludo Royale — Your next rival awaits" },
      { property: "og:description", content: "1v1 Ludo challenges. Real money. Real competition." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(recentChallengesQuery),
      context.queryClient.ensureQueryData(publicContactQuery),
    ]),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Home,
});

function Home() {
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [showWelcome, setShowWelcome] = useState(true);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data: sessionData }) => {
      setIsSignedIn(Boolean(sessionData.session));
    });
  }, []);
  return (
    <div className="min-h-screen pb-24">
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
          <Link to="/" aria-label="Ludo Royale home">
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
              {isSignedIn ? (
                <DropdownMenuItem asChild>
                  <Link to="/profile">Your profile</Link>
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem asChild>
                  <Link to="/auth">Player login</Link>
                </DropdownMenuItem>
              )}
              <DropdownMenuItem asChild>
                <Link to="/lobby">Challenges</Link>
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
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>
      <div className="bg-notice overflow-hidden py-2 text-sm font-bold text-notice-foreground">
        <style>{`@keyframes ludoTicker{0%{transform:translateX(100%)}100%{transform:translateX(-100%)}}`}</style>
        <div
          className="whitespace-nowrap"
          style={{ animation: "ludoTicker 22s linear infinite" }}
        >
          Sabko Ludo khelne ke liye Refer Karo Or Lifetime refferal Bonus Banao❤️‍🔥 Refer Bonus is
          Lifetime Bonus kyc bonus also available🔥Contact admin for any help.
        </div>
      </div>
      <div className="bg-wallet-strip px-4 py-2 text-center text-sm font-semibold text-wallet-strip-foreground">

      </div>
      <main className="mx-auto max-w-5xl px-4 py-6">
        {showWelcome ? (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="welcome-popup-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          >
            <div className="w-full max-w-md rounded-2xl border-2 border-border bg-card p-6 shadow-xl">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h2 id="welcome-popup-title" className="text-lg font-extrabold">
                  LUDO ROYALE ❤️
                </h2>
                <button
                  type="button"
                  aria-label="Close"
                  onClick={() => setShowWelcome(false)}
                  className="text-xl font-bold text-muted-foreground hover:text-foreground"
                >
                  ×
                </button>
              </div>
              <div className="mt-4 space-y-3 text-sm text-muted-foreground">
                <p>
                  Welcome to <strong className="text-foreground">Ludo Royale</strong>! Play 1v1 Ludo
                  matches and win real money.
                </p>
                <p>
                  Complete your <strong className="text-foreground">KYC</strong> (PAN &amp; Aadhaar)
                  to play. Deposits are only allowed from your KYC-verified name.
                </p>
                <p>
                  Withdrawals are available once every 6 hours (closed 12:00 AM – 8:00 AM IST).
                  Refer friends &amp; earn <strong className="text-foreground">1%</strong> on every
                  win!
                </p>
              </div>
              <div className="mt-5 flex justify-end">
                <Button type="button" onClick={() => setShowWelcome(false)}>
                  Close
                </Button>
              </div>
            </div>
          </div>
        ) : null}
        <section className="mb-8 grid items-center gap-8 rounded-3xl border-2 border-border bg-card p-6 md:grid-cols-2 md:p-10">
          <div>
            <h1 className="font-sans text-3xl font-extrabold tracking-tight md:text-4xl">
              PLAY LUDO ONLINE / LUDO KING
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              If you already have an account please click on login button Or if you are a new user,
              click on register button.
            </p>
            <Button asChild className="mt-6 rounded-sm px-6 font-bold">
              <Link to={isSignedIn ? "/lobby" : "/auth"}>
                {isSignedIn ? "GO TO DASHBOARD" : "LOGIN / REGISTER"}
              </Link>
            </Button>
          </div>
          <div className="flex justify-center">
            <svg
              viewBox="0 0 240 180"
              className="w-full max-w-xs drop-shadow-sm"
              aria-label="Ludo board"
            >
              <g transform="translate(120,90) scale(1,0.58) rotate(45)">
                <rect x="-70" y="-70" width="140" height="140" fill="#fff" stroke="#111" strokeWidth="4" />
                <rect x="-66" y="-66" width="54" height="54" fill="#ef4444" stroke="#111" strokeWidth="3" />
                <rect x="12" y="-66" width="54" height="54" fill="#3b82f6" stroke="#111" strokeWidth="3" />
                <rect x="-66" y="12" width="54" height="54" fill="#eab308" stroke="#111" strokeWidth="3" />
                <rect x="12" y="12" width="54" height="54" fill="#22c55e" stroke="#111" strokeWidth="3" />
                <polygon points="-12,-12 12,-12 0,0" fill="#3b82f6" stroke="#111" strokeWidth="2" />
                <polygon points="12,-12 12,12 0,0" fill="#22c55e" stroke="#111" strokeWidth="2" />
                <polygon points="12,12 -12,12 0,0" fill="#eab308" stroke="#111" strokeWidth="2" />
                <polygon points="-12,12 -12,-12 0,0" fill="#ef4444" stroke="#111" strokeWidth="2" />
                <circle cx="-48" cy="-48" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="-30" cy="-48" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="-48" cy="-30" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="-30" cy="-30" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="30" cy="-48" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="48" cy="-48" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="30" cy="-30" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="48" cy="-30" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="-48" cy="30" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="-30" cy="30" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="-48" cy="48" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="-30" cy="48" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="30" cy="30" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="48" cy="30" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="30" cy="48" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
                <circle cx="48" cy="48" r="6" fill="#fff" stroke="#111" strokeWidth="2" />
              </g>
            </svg>
          </div>
        </section>
        <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
          <div>
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-widest text-primary">
                  Find your next rival
                </p>
                <h1 className="mt-1 font-sans text-2xl font-extrabold">Let’s play, Royale!</h1>
              </div>
              <span className="shrink-0 rounded-sm border border-border bg-card px-2 py-1 text-xs font-bold">
                1v1 · Real money
              </span>
            </div>
            <RecentChallenges />
            <FairPlayNotice />
          </div>
          <aside className="space-y-5 md:sticky md:top-5">
            <section className="border border-border bg-card p-4">
              <h2 className="font-sans text-lg font-extrabold">Ready for a challenge?</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Create a room in your Ludo app, then find your opponent here.
              </p>
              <Button asChild className="mt-4 w-full rounded-sm">
                <Link to="/lobby">
                  <Swords /> Browse challenges <ArrowRight />
                </Link>
              </Button>
              <p className="mt-3 text-center text-xs text-muted-foreground">
                Minimum entry: ₹50
              </p>
            </section>
            <section id="how-it-works" className="scroll-mt-4 border border-border bg-card p-4">
              <h2 className="flex items-center gap-2 font-sans text-base font-extrabold">
                <ShieldCheck className="size-5 text-primary" /> Play fair. Every time.
              </h2>
              <p className="mt-3 bg-notice px-2 py-1 text-sm font-bold text-notice-foreground">
                Respect your opponent. No abusive language.
              </p>
              <ol className="mt-4 space-y-4 text-sm leading-relaxed">
                <li>
                  <strong className="text-primary">01 · Create</strong>
                  <p className="text-muted-foreground">
                    Set your amount and add your Ludo room code.
                  </p>
                </li>
                <li>
                  <strong className="text-primary">02 · Connect</strong>
                  <p className="text-muted-foreground">
                    Another player accepts. Both wallets need enough balance.
                  </p>
                </li>
                <li>
                  <strong className="text-primary">03 · Play & report</strong>
                  <p className="text-muted-foreground">
                    Play in your Ludo app, then submit your result here.
                  </p>
                </li>
              </ol>
              <p className="mt-4 border-t border-border pt-3 text-xs leading-relaxed text-muted-foreground">
                No game runs on this website. Coins have no cash value. Current challenges are 1v1.
              </p>
            </section>
            <Link
              to="/auth"
              className="block text-center text-sm font-bold text-primary underline underline-offset-4"
            >
              Register or sign in with your phone
            </Link>
          </aside>
        </div>
        <footer className="mt-7 border-t border-border pt-4 text-center text-xs text-muted-foreground">
          Ludo Royale · Not affiliated with any Ludo app.
        </footer>
      </main>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 bg-primary pb-[env(safe-area-inset-bottom)] text-primary-foreground"
      >
        <div className="mx-auto grid max-w-5xl grid-cols-5">
          <Link
            to="/"
            className="flex flex-col items-center gap-1 bg-primary-deep px-2 py-3 text-xs font-bold"
          >
            <House className="size-5" /> Home
          </Link>
          <Link
            to="/lobby"
            className="flex flex-col items-center gap-1 px-2 py-3 text-xs font-bold hover:bg-primary-deep"
          >
            <Swords className="size-5" /> Challenges
          </Link>
          <Link
            to="/wallet"
            className="flex flex-col items-center gap-1 px-2 py-3 text-xs font-bold hover:bg-primary-deep"
          >
            <Wallet className="size-5" /> Wallet
          </Link>
          <Link
            to="/deposit"
            className="flex flex-col items-center gap-1 px-2 py-3 text-xs font-bold hover:bg-primary-deep"
          >
            <ArrowDownToLine className="size-5" /> Deposit
          </Link>
          <Link
            to="/withdraw"
            className="flex flex-col items-center gap-1 px-2 py-3 text-xs font-bold hover:bg-primary-deep"
          >
            <ArrowUpFromLine className="size-5" /> Withdraw
          </Link>
        </div>
      </nav>
    </div>
  );
}
