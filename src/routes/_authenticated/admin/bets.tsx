import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { BetStatus, Coins, type BetStatusValue } from "@/components/BetStatus";
import { Pagination } from "@/components/Pagination";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { adminBetsQuery } from "@/lib/queries";
import { settleBetFn, cleanupCancelledChallengesFn } from "@/lib/admin.functions";
import { formatDateTime } from "@/lib/format";
import { MatchProof } from "@/components/MatchProof";

const statuses = ["all", "open", "matched", "disputed", "completed", "cancelled"] as const;
function statusValue(s: string | undefined): BetStatusValue | "all" {
  return statuses.find((x) => x === s) ?? "all";
}
export const Route = createFileRoute("/_authenticated/admin/bets")({
  validateSearch: z.object({
    status: z.string().optional(),
    page: z.number().default(1).catch(1),
    roomCode: z.string().optional(),
  }),
  loaderDeps: ({ search }) => ({
    status: statusValue(search.status),
    page: Math.max(1, search.page),
    roomCode: search.roomCode ?? "",
  }),
  loader: async ({ context, deps }) => {
    await context.queryClient.ensureQueryData(adminBetsQuery(deps.status, deps.page, deps.roomCode));
  },
  head: () => ({
    meta: [
      { title: "Bets & disputes — Ludo Royale admin" },
      { name: "description", content: "Review challenges and resolve disputed results." },
      { property: "og:title", content: "Ludo Royale bets" },
      { property: "og:description", content: "Challenge administration." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Bets,
});
function Bets() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const page = Math.max(1, search.page);
  const roomCode = search.roomCode ?? "";
  const { data } = useSuspenseQuery(adminBetsQuery(statusValue(search.status), page, roomCode));
  const qc = useQueryClient();
  const settle = useServerFn(settleBetFn);
  const cleanup = useServerFn(cleanupCancelledChallengesFn);
  const cleanupMutation = useMutation({
    mutationFn: cleanup,
    onSuccess: ({ removed }) => {
      toast.success(`${removed} cancelled challenges removed`);
      void qc.invalidateQueries();
    },
    onError: (e) => toast.error(e.message),
  });
  const mutation = useMutation({
    mutationFn: settle,
    onSuccess: () => {
      toast.success("Challenge settled");
      void qc.invalidateQueries();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold">Bets & disputes</h2>
        <div className="flex flex-wrap items-center gap-2">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const val = new FormData(e.currentTarget).get("roomCode");
              void navigate({
                search: {
                  status: statusValue(search.status),
                  page: 1,
                  roomCode: String(val ?? "").trim() || undefined,
                },
              });
            }}
            className="flex gap-2"
          >
            <Input
              name="roomCode"
              defaultValue={roomCode}
              placeholder="Search by room code"
              className="w-44"
            />
            <Button type="submit" variant="outline" size="sm">
              Find
            </Button>
          </form>
          <select
            aria-label="Filter bets"
            className="rounded-xl border-2 border-border bg-card px-3 py-2 text-sm"
            value={statusValue(search.status)}
            onChange={(e) =>
              void navigate({ search: { status: e.target.value, page: 1, roomCode: roomCode || undefined } })
            }
          >
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s === "all" ? "All challenges" : s}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button variant="destructive" disabled={cleanupMutation.isPending || mutation.isPending} onClick={() => {
          if (window.confirm("Permanently delete all cancelled challenges? Active matches, disputes, completed matches and wallet history will be preserved. This cannot be undone.")) cleanupMutation.mutate({});
        }}>{cleanupMutation.isPending ? "Cleaning..." : "Clean cancelled challenges"}</Button>
        <p className="text-xs text-muted-foreground">Only cancelled challenges are deleted. Wallet balances and coin history stay unchanged.</p>
      </div>
      <div className="mt-5 grid gap-4">
        {data.rows.length === 0 ? (
          <p className="rounded-2xl bg-muted p-6">No challenges found.</p>
        ) : (
          data.rows.map((b) => (
            <article key={b.id} className="rounded-2xl border-2 border-border bg-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-bold">
                    {b.creator?.display_name} vs {b.opponent?.display_name ?? "Waiting"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {formatDateTime(b.created_at)} · {b.id.slice(0, 8)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <Coins value={b.amount} />
                  <BetStatus status={b.status} />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-4 text-sm text-muted-foreground">
                <span className="font-semibold text-game-tag">
                  Game: {b.game_type ?? "Not specified"}
                </span>
                <span>
                  {b.creator?.display_name ?? "Creator"}:{" "}
                  {b.creator_claim ??
                    (b.status === "completed" && b.winner_id
                      ? b.winner_id === b.creator_id
                        ? "won"
                        : "lost"
                      : "No result")}
                </span>
                <span>
                  {b.opponent?.display_name ?? "Opponent"}:{" "}
                  {b.opponent_claim ??
                    (b.status === "completed" && b.winner_id
                      ? b.winner_id === b.opponent_id
                        ? "won"
                        : "lost"
                      : "No result")}
                </span>
                <span>Room: {b.challenge_room_codes?.room_code ?? "—"}</span>
                {b.status === "completed" && b.winner_id ? (
                  <span className="font-bold text-ludo-green">
                    Winner:{" "}
                    {b.winner_id === b.creator_id
                      ? (b.creator?.display_name ?? "Creator")
                      : (b.opponent?.display_name ?? "Opponent")}
                  </span>
                ) : null}
              </div>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <MatchProof
                  betId={b.id}
                  path={b.creator_proof}
                  label={`${b.creator?.display_name ?? "Creator"} win screenshot`}
                />
                <MatchProof
                  betId={b.id}
                  path={b.opponent_proof}
                  label={`${b.opponent?.display_name ?? "Opponent"} win screenshot`}
                />
              </div>
              {b.status === "disputed" && (
                <p className="mt-3 text-sm font-semibold text-destructive">
                  Manual review required: check screenshots and cancellation claims before deciding.
                </p>
              )}
              {["open", "matched", "disputed"].includes(b.status) ? (
                <div className="mt-4 flex flex-wrap gap-2">
                  {b.opponent_id
                    ? [
                        { id: b.creator_id, name: b.creator?.display_name },
                        { id: b.opponent_id, name: b.opponent?.display_name },
                      ].map((p) => (
                        <Button
                          key={p.id}
                          variant="outline"
                          disabled={mutation.isPending}
                          onClick={() => {
                            if (
                              window.confirm(
                                `Declare ${p.name} the winner? Coins will be paid and this cannot be undone.`,
                              )
                            )
                              mutation.mutate({ data: { betId: b.id, winnerId: p.id } });
                          }}
                        >
                          {p.name} wins
                        </Button>
                      ))
                    : null}
                  <Button
                    variant="ghost"
                    disabled={mutation.isPending}
                    onClick={() => {
                      if (window.confirm("Cancel this challenge and refund all held coins?"))
                        mutation.mutate({ data: { betId: b.id, winnerId: null } });
                    }}
                  >
                    Cancel & refund
                  </Button>
                </div>
              ) : null}
            </article>
          ))
        )}
      </div>
      <Pagination
        page={page}
        total={data.total}
        onPage={(next) => void navigate({ search: { ...search, page: next } })}
      />
    </div>
  );
}
