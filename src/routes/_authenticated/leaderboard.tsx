import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Trophy } from "lucide-react";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { leaderboardQuery } from "@/lib/queries";
export const Route = createFileRoute("/_authenticated/leaderboard")({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(leaderboardQuery);
  },
  head: () => ({
    meta: [
      { title: "Leaderboard — Ludo Royale" },
      { name: "description", content: "The top 50 Ludo Royale players." },
      { property: "og:title", content: "Ludo Royale leaderboard" },
      { property: "og:description", content: "Meet the champions." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Leaderboard,
});
function Leaderboard() {
  const { data } = useSuspenseQuery(leaderboardQuery);
  return (
    <div className="mx-auto max-w-3xl">
      <Trophy className="size-9 text-coin" />
      <h1 className="mt-3 text-4xl font-semibold">The hall of rivalry.</h1>
      <p className="mt-3 text-muted-foreground">Our top 50 players, ranked by wins.</p>
      <div className="mt-8 grid gap-3">
        {(data ?? []).length === 0 ? (
          <div className="rounded-3xl border-2 border-border bg-card p-10 text-center">
            <h2 className="text-2xl">The crown is waiting.</h2>
            <p className="mt-3 text-muted-foreground">
              Finish your first challenge to join the leaderboard.
            </p>
          </div>
        ) : (
          (data ?? []).map((p, i) => (
            <div
              key={p.id}
              className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 rounded-2xl border-2 border-border bg-card p-5"
            >
              <span className="flex size-10 items-center justify-center rounded-full bg-ludo-yellow-soft font-display text-xl">
                {i + 1}
              </span>
              <div>
                <p className="font-bold">{p.display_name}</p>
                <p className="text-xs text-muted-foreground">
                  {p.games_played} matches · {Math.round((p.games_won / p.games_played) * 100)}%
                  wins
                </p>
              </div>
              <p className="font-display text-2xl text-primary">
                {p.games_won}
                <span className="ml-1 font-sans text-xs text-muted-foreground">wins</span>
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
