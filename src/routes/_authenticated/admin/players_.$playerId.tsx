import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/Pagination";
import { AdminKycPhoto } from "@/components/AdminKycPhoto";
import { MatchProof } from "@/components/MatchProof";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { getAdminPlayerFn } from "@/lib/admin-player.functions";
import { playerMatchOutcome, type PlayerReportInput } from "@/lib/admin-player";

const options = (input: PlayerReportInput) => queryOptions({
  queryKey: ["admin", "player-detail", input],
  queryFn: () => getAdminPlayerFn({ data: input }),
  staleTime: 0,
  gcTime: 0,
});
const safeOutcome = (value: string): PlayerReportInput["outcome"] =>
  value === "won" || value === "lost" || value === "other" ? value : "all";
export const Route = createFileRoute("/_authenticated/admin/players_/$playerId")({
  validateSearch: z.object({ page: z.number().default(1).catch(1), outcome: z.string().default("all").catch("all"), view: z.boolean().default(false).catch(false) }),
  loaderDeps: ({ search }) => ({ page: Math.max(1, Math.min(100000, Math.floor(search.page))), outcome: safeOutcome(search.outcome), view: search.view }),
  loader: async ({ params, deps, context }) => {
    if (!z.string().uuid().safeParse(params.playerId).success) throw notFound();
    await context.queryClient.ensureQueryData(options({ playerId: params.playerId, ...deps }));
  },
  head: () => ({ meta: [
    { title: "Player details â€” Ludo2X admin" },
    { name: "description", content: "Private player profile, wallet ledger, KYC and match history." },
    { property: "og:title", content: "Player details â€” Ludo2X admin" },
    { property: "og:description", content: "Protected player history for administrators." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary" },
    { name: "robots", content: "noindex, nofollow" },
  ] }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: PlayerDetails,
});
function PlayerDetails() {
  const { playerId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const page = Math.max(1, Math.min(100000, Math.floor(search.page)));
  const outcome = safeOutcome(search.outcome);
  const { data } = useSuspenseQuery(options({ playerId, page, outcome, view: search.view }));
  const { report, permissions } = data;
  const p = report.profile;
  const pagesTotal = Math.max(report.totals?.transactions ?? 0, report.matchTotal, data.depositTotal, data.withdrawalTotal);
  return <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">{search.view ? "Player account view" : "Player details"}</h1>
      <Button asChild variant="outline"><Link to="/admin/players" search={{ page: 1 }}>Back to players</Link></Button>
    </div>
    {search.view ? <div role="status" className="rounded-xl border border-primary bg-muted p-4">
      Viewing {p.name} Â· Read-only Â· Your admin session is still active. This is not a player login. Payments, profile changes and match actions are disabled.
      <Button asChild variant="outline" className="mt-3"><Link to="/admin/players/$playerId" params={{ playerId }} search={{ view: false }}>Exit player view</Link></Button>
    </div> : <Button asChild variant="outline"><Link to="/admin/players/$playerId" params={{ playerId }} search={{ view: true }}>View as player</Link></Button>}
    <section className="rounded-2xl border border-border bg-card p-5">
      <h2 className="text-xl font-semibold">{p.name}</h2>
      <dl className="mt-3 grid gap-3 sm:grid-cols-2">
        <div><dt className="text-muted-foreground">Mobile number</dt><dd>{p.phone || "Not linked"}</dd></div>
        <div><dt className="text-muted-foreground">Account status</dt><dd>{p.blocked ? "Suspended" : "Active"}</dd></div>
        <div><dt className="text-muted-foreground">Wallet balance</dt><dd>{p.coins} coins</dd></div>
        <div><dt className="text-muted-foreground">Registered</dt><dd>{new Date(p.createdAt).toLocaleString()}</dd></div>
        <div className="min-w-0 sm:col-span-2"><dt className="text-muted-foreground">Player ID</dt><dd className="break-all">{p.id}</dd></div>
      </dl>
    </section>
    {report.totals && <section className="rounded-2xl border border-border p-5">
      <h2 className="text-xl font-semibold">Credit / debit history</h2>
      <p className="my-3">Total credited: {report.totals.credits} coins Â· Total debited: {report.totals.debits} coins Â· {report.totals.transactions} entries</p>
      <p className="mb-3 text-sm text-muted-foreground">Lifetime totals include all recorded wallet changes, not just this page. Credits include refunds; they are not all winnings.</p>
      {report.transactions.length === 0 && <p>No transactions on this page.</p>}
      <div className="grid gap-3">{report.transactions.map((t) => <article key={t.id} className="rounded-xl bg-muted p-4">
        <p className="font-semibold">{t.amount > 0 ? "Credit" : "Debit"}: {Math.abs(t.amount)} coins Â· Balance after: {t.balance_after}</p>
        <p>{t.reason.replaceAll("_", " ")} Â· {new Date(t.created_at).toLocaleString()}</p>
        {t.note && <p className="break-words text-sm">{t.note}</p>}
        {t.challenge_id && <p className="break-all text-xs text-muted-foreground">Match: {t.challenge_id}</p>}
      </article>)}</div>
    </section>}
    {permissions.includes("kyc") && <section className="rounded-2xl border border-border p-5">
      <h2 className="text-xl font-semibold">KYC details</h2>
      {data.kyc ? <dl className="mt-3 space-y-2">
        <div><dt>Legal name</dt><dd>{data.kyc.fullName}</dd></div>
        {data.kyc.panNumber && <div><dt>PAN number</dt><dd className="break-all">{data.kyc.panNumber}</dd></div>}
        {data.kyc.aadhaarNumber && <div><dt>Aadhaar number</dt><dd className="break-all">{data.kyc.aadhaarNumber}</dd></div>}
        {data.kyc.idNumber && <div><dt>{data.kyc.idType ?? "Identity number"}</dt><dd className="break-all">{data.kyc.idNumber}</dd></div>}
        <div><dt>Status</dt><dd>{data.kyc.status}</dd></div>
        <div><dt>Submitted</dt><dd>{new Date(data.kyc.submittedAt).toLocaleString()}</dd></div>
        {data.kyc.reviewedAt && <div><dt>Reviewed</dt><dd>{new Date(data.kyc.reviewedAt).toLocaleString()}</dd></div>}
        {data.kyc.adminNote && <div><dt>Admin note</dt><dd>{data.kyc.adminNote}</dd></div>}
      </dl> : <p className="mt-3">No KYC details submitted.</p>}
      <p className="mt-3 text-sm text-muted-foreground">Only existing saved details are shown. Photo references saved: {data.kyc?.telegramFileIds?.length ?? 0}.</p>
      {data.kyc?.telegramFileIds?.map((fileId, index) => <AdminKycPhoto key={fileId} playerId={playerId} fileId={fileId} index={index} />)}
    </section>}
    {report.matches && <section className="rounded-2xl border border-border p-5">
      <h2 className="text-xl font-semibold">Win / loss history</h2>
      <p className="my-3">{report.matches.won} won Â· {report.matches.lost} lost Â· {report.matches.active} active Â· {report.matches.disputed} under review Â· {report.matches.cancelled} cancelled Â· {report.matches.total} total</p>
      <p className="mb-3 text-sm text-muted-foreground">Wins and losses use settled results, not player claims. Net coins include all recorded debits and credits for that match.</p>
      <div className="mb-4 flex flex-wrap gap-2">{(["all", "won", "lost", "other"] as const).map((filter) => <Button key={filter} variant={outcome === filter ? "default" : "outline"} onClick={() => void navigate({ search: { ...search, outcome: filter, page: 1 } })}>{filter === "all" ? "All matches" : filter === "won" ? "Wins" : filter === "lost" ? "Losses" : "Other matches"}</Button>)}</div>
      {report.history.length === 0 && <p>No matches on this page.</p>}
      <div className="grid gap-3">{report.history.map((m) => <article key={m.id} className="rounded-xl bg-muted p-4">
        <h3 className="font-semibold">{m.creator_name} vs {m.opponent_name ?? "Waiting for opponent"} Â· {playerMatchOutcome(m.status, m.winner_id, playerId)}</h3>
        <p>{m.game_type ?? "Ludo"} Â· Stake: {m.amount} coins Â· Commission: {m.commission} coins</p>
        <p>Player net coins: {m.net_coins > 0 ? "+" : ""}{m.net_coins}</p>
        <p className="text-sm">Created: {new Date(m.created_at).toLocaleString()}{m.settled_at ? ` Â· Settled: ${new Date(m.settled_at).toLocaleString()}` : ""}</p>
        <p className="text-sm">Creator report: {m.creator_claim ?? "Not submitted"} Â· Opponent report: {m.opponent_claim ?? "Not submitted"}</p>
        <p className="text-sm">Room code: {m.room_code ?? "Not provided"}</p>
        <p className="break-all text-xs text-muted-foreground">Match ID: {m.id}</p>
        <MatchProof betId={m.id} path={m.creator_proof} label={`${m.creator_name} win screenshot`} />
        <MatchProof betId={m.id} path={m.opponent_proof} label={`${m.opponent_name ?? "Opponent"} win screenshot`} />
      </article>)}</div>
    </section>}
    {permissions.includes("deposits") && <section className="rounded-2xl border border-border p-5"><h2 className="text-xl font-semibold">Deposits</h2>
      <p className="my-3">{data.depositTotal} recorded orders</p>
      {data.deposits.length === 0 && <p>No deposits on this page.</p>}
      {data.deposits.map((d) => <article key={d.orderId} className="mt-3 rounded-xl bg-muted p-4"><p className="break-all font-semibold">{d.orderId} Â· {d.status}</p><p>Requested: â‚¹{d.requestedAmount ?? d.amount} Â· Gateway amount: â‚¹{d.amount}</p><p className="break-all text-sm">UTR: {d.utr || "Not available"} Â· {new Date(d.createdAt).toLocaleString()}</p></article>)}
    </section>}
    {permissions.includes("withdrawals") && <section className="rounded-2xl border border-border p-5"><h2 className="text-xl font-semibold">Withdrawals</h2>
      <p className="my-3">{data.withdrawalTotal} recorded requests</p>
      {data.withdrawals.length === 0 && <p>No withdrawals on this page.</p>}
      {data.withdrawals.map((w) => <article key={w.id} className="mt-3 rounded-xl bg-muted p-4"><p className="font-semibold">{w.amount} coins Â· {w.status}</p><p>Fee: {w.feeAmount} Â· Net amount: {w.netAmount} Â· {w.method.toUpperCase()}</p><p className="break-all text-sm">{w.upiId || [w.accountHolder, w.bankName, w.accountNumber, w.ifsc].filter(Boolean).join(" Â· ")}</p><p>{new Date(w.createdAt).toLocaleString()}</p>{w.adminNote && <p>{w.adminNote}</p>}</article>)}
    </section>}
    <Pagination page={page} total={pagesTotal} onPage={(next) => void navigate({ search: { ...search, page: next } })} />
  </div>;
}
