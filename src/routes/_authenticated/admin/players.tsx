import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Coins } from "@/components/BetStatus";
import { Pagination } from "@/components/Pagination";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { adminPlayersQuery, meQuery } from "@/lib/queries";
import { adjustCoinsFn, setBlockedFn, setAdminRoleFn } from "@/lib/admin.functions";
import { ADMIN_PERMISSIONS, ALL_ADMIN_PERMISSIONS, type AdminPermission } from "@/lib/admin-permissions";
import { getAllAdminPermissionsFn, saveAdminPermissionsFn } from "@/lib/admin-permissions.functions";
export const Route = createFileRoute("/_authenticated/admin/players")({
  validateSearch: z.object({ q: z.string().optional(), page: z.number().default(1).catch(1) }),
  loaderDeps: ({ search }) => ({ q: search.q ?? "", page: Math.max(1, search.page) }),
  loader: async ({ context, deps }) => {
    await context.queryClient.ensureQueryData(adminPlayersQuery(deps.q, deps.page));
  },
  head: () => ({
    meta: [
      { title: "Players — Ludo Royale admin" },
      { name: "description", content: "Manage players and free coins." },
      { property: "og:title", content: "Ludo Royale players" },
      { property: "og:description", content: "Player administration." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Players,
});
function Players() {
  const search = Route.useSearch();
  const page = Math.max(1, search.page);
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(adminPlayersQuery(search.q ?? "", page));
  const { data: me } = useSuspenseQuery(meQuery);
  const qc = useQueryClient();
  const adjust = useServerFn(adjustCoinsFn);
  const block = useServerFn(setBlockedFn);
  const role = useServerFn(setAdminRoleFn);
  const onSuccess = () => {
    toast.success("Player updated");
    void qc.invalidateQueries();
  };
  const onError = (e: Error) => toast.error(e.message);
  const coins = useMutation({ mutationFn: adjust, onSuccess, onError });
  const blocked = useMutation({ mutationFn: block, onSuccess, onError });
  const roles = useMutation({ mutationFn: role, onSuccess, onError });
  const { data: allPerms } = useQuery({
    queryKey: ["admin", "all-permissions"],
    queryFn: () => getAllAdminPermissionsFn(),
  });
  const savePerms = useMutation({
    mutationFn: (input: { userId: string; permissions: AdminPermission[] }) =>
      saveAdminPermissionsFn({ data: input }),
    onSuccess: () => {
      toast.success("Admin permissions updated");
      void qc.invalidateQueries({ queryKey: ["admin", "all-permissions"] });
      void qc.invalidateQueries({ queryKey: ["my-admin-permissions"] });
    },
    onError,
  });
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold">Players</h2>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = new FormData(e.currentTarget).get("q");
            void navigate({ search: { q: String(q ?? ""), page: 1 } });
          }}
          className="flex gap-2"
        >
          <Input
            name="q"
            aria-label="Search players"
            placeholder="Search by name or mobile number"
            maxLength={100}
            defaultValue={search.q ?? ""}
          />
          <Button variant="outline">Search</Button>
        </form>
      </div>
      <div className="mt-5 grid gap-3">
        {data.rows.length === 0 ? (
          <p className="rounded-2xl bg-muted p-6">No players found.</p>
        ) : (
          [...data.rows]
            .sort((a, b) => {
              const aAdmin = data.adminIds.includes(a.id) ? 0 : 1;
              const bAdmin = data.adminIds.includes(b.id) ? 0 : 1;
              return aAdmin - bAdmin;
            })
            .map((p) => (
            <article
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-border bg-card p-5"
            >
              <div>
                <p className="font-bold">
                  {p.display_name}{" "}
                  {data.adminIds.includes(p.id) && allPerms?.[p.id] ? (
                    <span className="ml-2 text-xs text-primary">Admin</span>
                  ) : null}
                  {p.is_blocked ? (
                    <span className="ml-2 text-xs text-destructive">Blocked</span>
                  ) : null}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Mobile: {p.phone || "Not linked"}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {p.games_won} wins · {p.games_played} matches
                </p>
                <Coins className="mt-2" value={p.wallets?.coins ?? 0} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <Link to="/admin/players/$playerId" params={{ playerId: p.id }}>View full profile</Link>
                </Button>
                <Button asChild variant="outline">
                  <Link to="/admin/players/$playerId" params={{ playerId: p.id }} search={{ view: true }}>View as player</Link>
                </Button>
                <Button
                  variant="outline"
                  disabled={coins.isPending}
                  onClick={() => {
                    const raw = window.prompt(
                      `Add or remove free coins for ${p.display_name}. Use a negative number to remove.`,
                    );
                    if (raw === null) return;
                    const amount = Number(raw);
                    if (!Number.isInteger(amount) || amount === 0) {
                      toast.error("Enter a whole number, not zero");
                      return;
                    }
                    const note = window.prompt("Reason for this change") ?? "";
                    coins.mutate({ data: { userId: p.id, amount, note } });
                  }}
                >
                  Change coins
                </Button>
                <Button
                  variant="outline"
                  disabled={blocked.isPending || p.id === me.id}
                  onClick={() => {
                    if (window.confirm(`${p.is_blocked ? "Unblock" : "Block"} ${p.display_name}?`))
                      blocked.mutate({ data: { userId: p.id, blocked: !p.is_blocked } });
                  }}
                >
                  {p.is_blocked ? "Unblock" : "Block"}
                </Button>
                <Button
                  variant="ghost"
                  disabled={roles.isPending || p.id === me.id}
                  onClick={() => {
                    const makeAdmin = !data.adminIds.includes(p.id);
                    if (
                      window.confirm(
                        `${makeAdmin ? "Give admin access to" : "Remove admin access from"} ${p.display_name}?`,
                      )
                    )
                      roles.mutate({ data: { userId: p.id, makeAdmin } });
                  }}
                >
                  {data.adminIds.includes(p.id) ? "Remove admin" : "Make admin"}
                </Button>
              </div>
              {data.adminIds.includes(p.id) && allPerms?.[p.id] ? (
                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-border bg-background p-3 text-xs">
                  <span className="font-bold text-muted-foreground">Permissions:</span>
                  {ADMIN_PERMISSIONS.map((perm) => {
                    const current = allPerms?.[p.id] ?? ALL_ADMIN_PERMISSIONS;
                    const checked = current.includes(perm.key);
                    return (
                      <label key={perm.key} className="inline-flex cursor-pointer items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={savePerms.isPending}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...new Set([...current, perm.key])]
                              : current.filter((k) => k !== perm.key);
                            savePerms.mutate({ userId: p.id, permissions: next });
                          }}
                        />
                        <span>{perm.label}</span>
                      </label>
                    );
                  })}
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
