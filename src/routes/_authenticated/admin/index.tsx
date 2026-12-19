import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Users, Swords, Coins, Flag } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { adminStatsQuery } from "@/lib/queries";
import { getTodayPaymentsSummaryFn } from "@/lib/withdrawals.functions";
import { formatCoins, formatDateTime } from "@/lib/format";
export const Route = createFileRoute("/_authenticated/admin/")({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(adminStatsQuery);
  },
  head: () => ({
    meta: [
      { title: "Admin overview — Ludo Royale" },
      { name: "description", content: "Players, challenges and free coins overview." },
      { property: "og:title", content: "Ludo Royale admin" },
      { property: "og:description", content: "Administration overview." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Overview,
});
function Overview() {
  const { data: s } = useSuspenseQuery(adminStatsQuery);
  const { data: today } = useQuery({
    queryKey: ["admin", "today-payments"],
    queryFn: () => getTodayPaymentsSummaryFn(),
  });
  return (
    <div>
      <p className="mb-5 text-muted-foreground">Everything happening in your community.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            label: "Players",
            value: s.players,
            detail: `${s.new_players_7d} new this week`,
            icon: Users,
            color: "bg-ludo-blue-soft",
          },
          {
            label: "Total challenges",
            value: s.bets_total,
            detail: `${s.bets_completed} completed`,
            icon: Swords,
            color: "bg-ludo-green-soft",
          },
          {
            label: "Coins in wallets",
            value: s.coins_in_wallets,
            detail: `${formatCoins(s.coins_in_bets)} held in bets`,
            icon: Coins,
            color: "bg-ludo-yellow-soft",
          },
          {
            label: "Disputes",
            value: s.bets_disputed,
            detail: "Waiting for your decision",
            icon: Flag,
            color: "bg-ludo-red-soft",
          },
        ].map((card) => (
          <div key={card.label} className="rounded-3xl border-2 border-border bg-card p-5">
            <span className={`flex size-10 items-center justify-center rounded-xl ${card.color}`}>
              <card.icon className="size-5" />
            </span>
            <p className="mt-4 text-sm text-muted-foreground">{card.label}</p>
            <p className="mt-1 font-display text-4xl">{formatCoins(card.value)}</p>
            <p className="mt-2 text-xs text-muted-foreground">{card.detail}</p>
          </div>
        ))}
      </div>
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <section className="rounded-3xl border-2 border-border bg-card p-6">
          <h2 className="text-xl">Challenges this week</h2>
          <div className="mt-5 grid gap-3">
            {s.daily.map((d) => (
              <div
                key={d.day}
                className="grid grid-cols-[50px_minmax(0,1fr)_30px] items-center gap-3 text-xs"
              >
                <span>{d.day}</span>
                <div className="h-3 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary"
                    style={{
                      width: `${(d.bets / Math.max(1, ...s.daily.map((x) => x.bets))) * 100}%`,
                    }}
                  />
                </div>
                <span className="text-right">{d.bets}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="rounded-3xl border-2 border-border bg-card p-6">
          <h2 className="text-xl">At a glance</h2>
          <dl className="mt-5 grid gap-3 text-sm">
            {[
              ["Open challenges", s.bets_open],
              ["Matches in progress", s.bets_matched],
              ["Blocked players", s.blocked],
              ["Commission collected", `${formatCoins(s.commission)} coins`],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between border-b border-border pb-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <Link
            to="/admin/bets"
            search={{ status: "disputed" }}
            className="mt-4 inline-block text-sm font-bold text-primary"
          >
            Review disputes →
          </Link>
        </div>
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border-2 border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold">Today&apos;s Deposits</h3>
            <span className="text-xl font-bold text-ludo-green">
              ₹{today?.todayDepositTotal ?? 0}
            </span>
          </div>
          <div className="mt-4 divide-y divide-border text-sm">
            {(today?.todayDeposits ?? []).length === 0 ? (
              <p className="py-3 text-muted-foreground">No deposits today.</p>
            ) : (
              (today?.todayDeposits ?? []).map((d) => (
                <div key={d.orderId} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-semibold">{d.orderId}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(d.createdAt)}
                      {d.utr ? ` • UTR: ${d.utr}` : ""}
                    </p>
                  </div>
                  <span className="font-bold text-ludo-green">+₹{d.amount}</span>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="rounded-3xl border-2 border-border bg-card p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold">Today&apos;s Withdrawals</h3>
            <span className="text-xl font-bold text-destructive">
              ₹{today?.todayWithdrawTotal ?? 0}
            </span>
          </div>
          <div className="mt-4 divide-y divide-border text-sm">
            {(today?.todayWithdrawals ?? []).length === 0 ? (
              <p className="py-3 text-muted-foreground">No approved withdrawals today.</p>
            ) : (
              (today?.todayWithdrawals ?? []).map((w) => (
                <div key={w.id} className="flex items-center justify-between py-2.5">
                  <div>
                    <p className="font-semibold">
                      {w.id} ({w.method.toUpperCase()})
                    </p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(w.createdAt)}</p>
                  </div>
                  <span className="font-bold text-destructive">-₹{w.netAmount}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
        </section>
      </div>
    </div>
  );
}
