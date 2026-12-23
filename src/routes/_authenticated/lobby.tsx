import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Plus, Swords, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BetStatus, Coins } from "@/components/BetStatus";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { createBetFn, acceptBetFn } from "@/lib/bets.functions";
import { betInputSchema, minimumBet, winnerPrize } from "@/lib/bet-rules";
import { meQuery, myBetsQuery, openBetsQuery, settingsQuery } from "@/lib/queries";
import { timeAgo } from "@/lib/format";
import { RecentChallenges } from "@/components/RecentChallenges";
import { FairPlayNotice } from "@/components/FairPlayNotice";
import { gameCategories } from "@/lib/game-types";
import { getGameCatalogFn } from "@/lib/game-types.functions";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
export const Route = createFileRoute("/_authenticated/lobby")({
  loader: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    await Promise.all([
      context.queryClient.ensureQueryData(openBetsQuery),
      context.queryClient.ensureQueryData(myBetsQuery(me.id)),
    ]);
  },
  head: () => ({
    meta: [
      { title: "Find a rival — Ludo Royale" },
      { name: "description", content: "Create or accept a free-coin 1v1 Ludo challenge." },
      { property: "og:title", content: "Ludo Royale challenges" },
      { property: "og:description", content: "Find your next rival." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Lobby,
});
function Lobby() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: settings } = useSuspenseQuery(settingsQuery);
  const { data: open } = useSuspenseQuery(openBetsQuery);
  const { data: mine } = useSuspenseQuery(myBetsQuery(me.id));
  const [amount, setAmount] = useState("50");
  const [code, setCode] = useState("");
  const [gameType, setGameType] = useState("");
  const navigate = useNavigate();
  const qc = useQueryClient();
  const create = useServerFn(createBetFn);
  const accept = useServerFn(acceptBetFn);
  const created = useMutation({
    mutationFn: create,
    onSuccess: ({ id }) => {
      void qc.invalidateQueries();
      void navigate({ to: "/bets/$betId", params: { betId: id } });
    },
    onError: (e) => toast.error(e.message),
  });
  const accepted = useMutation({
    mutationFn: accept,
    onSuccess: ({ id }) => {
      void qc.invalidateQueries();
      void navigate({ to: "/bets/$betId", params: { betId: id } });
    },
    onError: (e) => toast.error(e.message),
  });
  const available = (open ?? []).filter((b) => b.creator_id !== me.id);
  const { data: catalog } = useQuery({
    queryKey: ["game-catalog"],
    queryFn: () => getGameCatalogFn(),
    initialData: gameCategories,
  });

  return (
    <div>
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-primary">Hey, {me.displayName} 👋</p>
          <h1 className="mt-1 font-sans text-2xl font-extrabold">Challenge lobby</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Pick a challenge. Meet your rival. Play in your Ludo app.
          </p>
        </div>
        <span className="hidden rounded-sm bg-wallet-strip px-3 py-2 text-xs font-bold text-wallet-strip-foreground sm:block">
          1v1 · Real money matches
        </span>
      </div>
      {settings.announcement ? (
        <p className="mt-4 bg-notice p-3 text-sm font-semibold text-notice-foreground">
          {settings.announcement}
        </p>
      ) : null}
      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <section>
          <h2 className="font-sans text-lg font-extrabold">
            Open challenges <span className="text-muted-foreground">({available.length})</span>
          </h2>
          <div className="mt-3 divide-y divide-border border-y border-border bg-card">
            {available.length === 0 ? (
              <div className="p-8 text-center">
                <Swords className="mx-auto size-10 text-muted-foreground" />
                <h3 className="mt-4 text-xl">Be the first to challenge.</h3>
                <p className="mt-2 text-sm text-muted-foreground">
                  No open challenges yet. Create one and invite a friend.
                </p>
              </div>
            ) : (
              available.map((b) => (
                <article
                  key={b.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4"
                >
                  <div className="min-w-0">
                    <p className="text-sm leading-relaxed">
                      <strong>{b.creator?.display_name ?? "Player"}</strong> has set a challenge{" "}
                      <span className="text-xs font-normal text-muted-foreground">
                        · {timeAgo(b.created_at)}
                      </span>
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-sm bg-wallet-strip px-2 py-1 text-wallet-strip-foreground">
                        Entry <Coins value={b.amount} />
                      </span>
                      <span className="rounded-sm bg-game-tag px-2 py-1 text-game-tag-foreground">
                        {b.game_type ?? "Game type not specified"}
                      </span>
                      <span className="self-center text-muted-foreground">
                        Winner <Coins value={winnerPrize(b.amount, settings.house_cut_percent)} />
                      </span>
                    </div>
                  </div>
                  <Button
                    variant="default"
                    className="rounded-sm"
                    disabled={me.isBlocked || me.coins < b.amount || accepted.isPending}
                    onClick={() => accepted.mutate({ data: { betId: b.id } })}
                  >
                    Accept
                  </Button>
                </article>
              ))
            )}
          </div>
          <h2 className="mt-6 font-sans text-lg font-extrabold">Your challenges</h2>
          <div className="mt-4 grid gap-3">
            {(mine ?? []).length === 0 ? (
              <p className="rounded-2xl bg-muted p-5 text-sm text-muted-foreground">
                Your challenges will appear here.
              </p>
            ) : (
              (mine ?? []).slice(0, 5).map((b) => (
                <Link
                  key={b.id}
                  to="/bets/$betId"
                  params={{ betId: b.id }}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b border-border bg-card p-4 hover:bg-accent"
                >
                  <div>
                    <Coins value={b.amount} />
                    <p className="mt-2 text-sm font-semibold text-game-tag">
                      {b.game_type ?? "Game type not specified"}
                    </p>
                    <span className="ml-3 text-sm text-muted-foreground">
                      {b.opponent
                        ? `${b.creator?.display_name} vs ${b.opponent.display_name}`
                        : "Your open challenge"}
                    </span>
                    <div className="mt-2">
                      <BetStatus status={b.status} />
                    </div>
                  </div>
                  <ArrowRight className="size-5" />
                </Link>
              ))
            )}
          </div>
          <div className="mt-6">
            <RecentChallenges />
            <FairPlayNotice />
          </div>
        </section>
        <aside className="order-first lg:order-last">
          <form
            className="border border-border bg-card p-5"
            onSubmit={(e) => {
              e.preventDefault();
              const parsed = betInputSchema.safeParse({
                amount: Number(amount),
                roomCode: code,
                gameType,
              });
              if (!parsed.success) {
                toast.error(parsed.error.issues[0]?.message ?? "Check your details");
                return;
              }
              if (parsed.data.amount < minimumBet(settings.min_bet)) {
                toast.error(`Minimum bet is ${settings.min_bet} coins`);
                return;
              }
              created.mutate({ data: parsed.data });
            }}
          >
            <span className="flex size-11 items-center justify-center rounded-2xl bg-accent">
              <Plus />
            </span>
            <h2 className="mt-4 font-sans text-xl font-extrabold">Create a challenge</h2>
            <p className="mt-2 text-sm text-muted-foreground">Set your amount and room code.</p>
            <label className="mt-5 block text-sm font-bold" htmlFor="game-type">
              Game type
            </label>
            <Select value={gameType} onValueChange={setGameType} required>
              <SelectTrigger id="game-type" className="mt-2" aria-label="Game type">
                <SelectValue placeholder="Select game type" />
              </SelectTrigger>
              <SelectContent>
                {catalog
                  .filter((category) => category.id !== "team")
                  .map((category) => (
                    <SelectGroup key={category.id}>
                      <SelectLabel>{category.name}</SelectLabel>
                      {category.games.map((game) => (
                        <SelectItem key={game.name} value={game.name}>
                          {game.name}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  ))}
              </SelectContent>
            </Select>
            <p className="mt-2 text-xs text-muted-foreground">
              Choose the variant you will play in your external app. Team game is list-only.
            </p>
            <label className="mt-5 block text-sm font-bold" htmlFor="bet-amount">
              Bet amount (₹)
            </label>
            <Input
              id="bet-amount"
              className="mt-2"
              type="number"
              min={minimumBet(settings.min_bet)}
              max={1000000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <div className="mt-2 flex gap-2">
              {[50, 100, 200, 500].map((n) => (
                <button
                  type="button"
                  key={n}
                  className="rounded-full bg-muted px-3 py-1 text-xs font-bold hover:bg-accent"
                  onClick={() => setAmount(String(n))}
                >
                  {n}
                </button>
              ))}
            </div>
            <label className="mt-5 block text-sm font-bold" htmlFor="room-code">
              Ludo room code
            </label>
            <Input
              id="room-code"
              className="mt-2"
              inputMode="numeric"
              placeholder="Code from your Ludo app"
              value={code}
              maxLength={8}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 8))}
              required
            />
            <p className="mt-2 text-xs text-muted-foreground">
              Only your opponent can see the code after accepting.
            </p>
            <div className="mt-5 rounded-xl bg-ludo-yellow-soft p-3 text-sm">
              <div className="flex justify-between">
                <span>Winner receives</span>
                <Coins value={winnerPrize(Number(amount) || 0, settings.house_cut_percent)} />
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {settings.house_cut_percent}% platform commission
              </p>
            </div>
            <Button
              variant="default"
              size="xl"
              className="mt-5 w-full rounded-sm"
              disabled={created.isPending || me.isBlocked || me.coins < Number(amount)}
            >
              Create challenge <ArrowRight />
            </Button>
            {me.coins < Number(amount) ? (
              <p className="mt-3 text-xs text-destructive">
                Not enough balance. Deposit money to play.
              </p>
            ) : null}
          </form>
          <p className="mt-4 px-3 text-center text-xs leading-relaxed text-muted-foreground">
            Coins are held when you create or accept a challenge. An open challenge can be cancelled
            for a full refund.
          </p>
        </aside>
      </div>
    </div>
  );
}
