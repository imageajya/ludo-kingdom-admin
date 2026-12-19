import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { MatchProof } from "@/components/MatchProof";
import { toast } from "sonner";
import { Copy, Swords } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BetStatus, Coins } from "@/components/BetStatus";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { acceptBetFn, cancelOpenBetFn, submitResultFn } from "@/lib/bets.functions";
import { betQuery, meQuery, settingsQuery } from "@/lib/queries";
import { winnerPrize } from "@/lib/bet-rules";
export const Route = createFileRoute("/_authenticated/bets/$betId")({
  loader: async ({ context, params }) => {
    await context.queryClient.ensureQueryData(betQuery(params.betId));
  },
  head: () => ({
    meta: [
      { title: "Your challenge — Ludo Royale" },
      { name: "description", content: "Room code and result of your 1v1 Ludo challenge." },
      { property: "og:title", content: "Ludo Royale challenge" },
      { property: "og:description", content: "Your 1v1 match." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Bet,
});
function Bet() {
  const { betId } = Route.useParams();
  const { data: bet } = useSuspenseQuery(betQuery(betId));
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: settings } = useSuspenseQuery(settingsQuery);
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const qc = useQueryClient();
  const accept = useServerFn(acceptBetFn);
  const accepted = useMutation({
    mutationFn: accept,
    onSuccess: () => {
      void qc.invalidateQueries();
    },
    onError: (e) => toast.error(e.message),
  });
  const cancel = useServerFn(cancelOpenBetFn);
  const report = useServerFn(submitResultFn);
  const cancelled = useMutation({
    mutationFn: cancel,
    onSuccess: () => {
      toast.success("Challenge cancelled. Coins refunded.");
      void qc.invalidateQueries();
    },
    onError: (e) => toast.error(e.message),
  });
  const reported = useMutation({
    mutationFn: report,
    onSuccess: () => {
      toast.success("Result submitted");
      void qc.invalidateQueries();
    },
    onError: (e) => toast.error(e.message),
  });
  const isCreator = bet.creator_id === me.id;
  const isPlayer = isCreator || bet.opponent_id === me.id;
  const claim = isCreator ? bet.creator_claim : bet.opponent_claim;
  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/lobby" className="text-sm font-bold text-muted-foreground">
        ← Back to challenges
      </Link>
      <div className="mt-5 rounded-3xl border-2 border-border bg-card p-6 sm:p-8">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-3xl font-semibold">Your 1v1 challenge</h1>
          <BetStatus status={bet.status} />
        </div>
        <p
          className="mt-4 inline-block rounded-sm bg-game-tag px-3 py-1.5 text-sm font-semibold text-game-tag-foreground"
          data-testid="challenge-game-type"
        >
          {bet.game_type ?? "Game type not specified"}
        </p>
        <div className="mt-8 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4 text-center">
          <div>
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-ludo-red-soft font-display text-2xl">
              {bet.creator?.display_name.slice(0, 1)}
            </span>
            <p className="mt-2 font-bold">{bet.creator?.display_name}</p>
            <p className="text-xs text-muted-foreground">Creator</p>
          </div>
          <Swords className="size-6 text-primary" />
          <div>
            <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-ludo-blue-soft font-display text-2xl">
              {bet.opponent?.display_name.slice(0, 1) ?? "?"}
            </span>
            <p className="mt-2 font-bold">{bet.opponent?.display_name ?? "Waiting for a rival"}</p>
            <p className="text-xs text-muted-foreground">Opponent</p>
          </div>
        </div>
        <div className="mt-7 flex justify-between rounded-2xl bg-ludo-yellow-soft p-4">
          <span>
            Bet <Coins value={bet.amount} />
          </span>
          <span>
            Winner <Coins value={winnerPrize(bet.amount, settings.house_cut_percent)} />
          </span>
        </div>
        {bet.status === "open" ? (
          <div className="mt-6">
            <p className="text-sm text-muted-foreground">
              Waiting for a player to accept. Share this challenge with a friend.
            </p>
            <Button
              variant="outline"
              className="mt-3"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(window.location.href);
                  toast.success("Challenge link copied");
                } catch {
                  toast.error("Copy the address from your browser");
                }
              }}
            >
              <Copy /> Copy challenge link
            </Button>
            {!isCreator ? (
              <Button
                variant="pop"
                className="ml-2 mt-3"
                disabled={accepted.isPending || me.isBlocked || me.coins < bet.amount}
                onClick={() => accepted.mutate({ data: { betId } })}
              >
                Accept challenge
              </Button>
            ) : null}
            {isCreator ? (
              <Button
                variant="ghost"
                className="ml-2 mt-3"
                disabled={cancelled.isPending}
                onClick={() => cancelled.mutate({ data: { betId } })}
              >
                Cancel challenge
              </Button>
            ) : null}
          </div>
        ) : null}
        {bet.roomCode && isPlayer && (bet.status === "open" || bet.status === "matched") ? (
          <div className="mt-6 rounded-2xl border-2 border-border p-5">
            <p className="text-sm font-bold">Ludo room code</p>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-display text-3xl tracking-widest">{bet.roomCode}</span>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(bet.roomCode ?? "");
                    toast.success("Room code copied");
                  } catch {
                    toast.error("Please copy the code manually");
                  }
                }}
              >
                <Copy />
                Copy
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Open your Ludo app and join this room. The game is not played on this website.
            </p>
          </div>
        ) : null}
        {(bet.status === "matched" || bet.status === "disputed") && isPlayer ? (
          <div className="mt-6">
            <h2 className="text-xl font-semibold">Submit your result</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              I won requires a screenshot. A win + loss pays automatically. Conflicting reports or
              cancellation after acceptance require admin review.
            </p>
            {claim ? (
              <p className="mt-3 rounded-xl bg-muted p-3 text-sm">
                You reported: <strong>{claim}</strong>. Waiting for the other result or admin
                review.
              </p>
            ) : (
              <div className="mt-4">
                <label htmlFor="win-screenshot" className="text-sm font-bold">
                  Win screenshot (required for I won)
                </label>
                <Input
                  id="win-screenshot"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="mt-2"
                  onChange={(e) => setScreenshot(e.target.files?.[0] ?? null)}
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  PNG, JPG or WebP · Up to 5 MB · Only players and admins can view it.
                </p>
                <div className="mt-4 flex flex-wrap gap-3">
                  {(
                    [
                      ["won", "I won"],
                      ["lost", "I lost"],
                      ["cancel", "Request cancellation"],
                    ] as const
                  ).map(([value, label]) => (
                    <Button
                      key={value}
                      variant={value === "won" ? "pop" : "outline"}
                      disabled={reported.isPending || (value === "won" && !screenshot)}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Submit "${label}"? This may settle the challenge and cannot be undone.`,
                          )
                        ) {
                          const data = new FormData();
                          data.set("betId", betId);
                          data.set("claim", value);
                          if (value === "won" && screenshot) data.set("screenshot", screenshot);
                          reported.mutate({ data });
                        }
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
        {isPlayer && (
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <MatchProof path={bet.creator_proof} label="creator win screenshot" />
            <MatchProof path={bet.opponent_proof} label="opponent win screenshot" />
          </div>
        )}
        {bet.status === "disputed" ? (
          <p className="mt-6 rounded-2xl bg-ludo-red-soft p-5 text-sm">
            This match needs admin verification. Your coins remain held until an admin reviews the
            results or cancellation request.
          </p>
        ) : null}
        {bet.status === "completed" ? (
          <div className="mt-6 rounded-2xl bg-ludo-green-soft p-6 text-center">
            <h2 className="text-2xl">
              {bet.winner_id === me.id
                ? "You won! 🎉"
                : `${bet.winner_id === bet.creator_id ? bet.creator?.display_name : bet.opponent?.display_name} won`}
            </h2>
            <p className="mt-2 text-sm">
              Winner received {bet.amount * 2 - bet.commission} coins · Commission {bet.commission}{" "}
              coins
            </p>
          </div>
        ) : null}
        {bet.status === "cancelled" ? (
          <p className="mt-6 rounded-2xl bg-muted p-5 text-sm">
            This challenge was cancelled. All held coins have been refunded.
          </p>
        ) : null}
      </div>
    </div>
  );
}
