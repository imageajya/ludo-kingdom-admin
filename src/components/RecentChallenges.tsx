import { ClientOnly } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { recentChallengesQuery } from "@/lib/queries";
import { BetStatus, Coins } from "@/components/BetStatus";

export function RecentChallenges() {
  return (
    <ClientOnly
      fallback={
        <section>
          <h2 className="font-sans text-lg font-extrabold">RECENT CHALLENGES</h2>
          <p role="status" className="mt-3 p-4 text-sm text-muted-foreground">
            Loading recent challenges…
          </p>
        </section>
      }
    >
      <RecentChallengeList />
    </ClientOnly>
  );
}
function RecentChallengeList() {
  const { data } = useSuspenseQuery(recentChallengesQuery);
  return (
    <section aria-labelledby="recent-heading">
      <h2 id="recent-heading" className="font-sans text-lg font-extrabold">
        RECENT CHALLENGES
      </h2>
      <p className="mt-1 text-xs text-muted-foreground">
        Latest 20 challenges · Accepted matches appear In progress.
      </p>
      <div className="mt-3 divide-y divide-border border-y border-border bg-card">
        {!data.length ? (
          <p className="p-6 text-sm text-muted-foreground">No recent challenges yet.</p>
        ) : (
          data.slice(0, 5).map((b) => (
            <article
              key={b.id}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 p-4"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold break-words">
                  {b.creator_name}{" "}
                  {b.opponent_name ? `vs ${b.opponent_name}` : "has set a challenge"}
                </p>
                <p className="mt-2 text-xs font-semibold text-game-tag">
                  {b.game_type ?? "Game type not specified"}
                </p>
                <p className="mt-2 text-xs">
                  Entry <Coins value={b.amount} />
                </p>
              </div>
              <BetStatus status={b.status} />
            </article>
          ))
        )}
      </div>
    </section>
  );
}
