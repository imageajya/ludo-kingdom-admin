import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { meQuery } from "@/lib/queries";
export const Route = createFileRoute("/_authenticated/admin")({
  beforeLoad: async ({ context }) => {
    const me = await context.queryClient.ensureQueryData(meQuery);
    if (!me.isAdmin) throw new Error("Only admins can open this page");
  },
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: () => (
    <div>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold">Admin panel</h1>
        <nav aria-label="Admin" className="flex flex-wrap gap-1">
          {(
            [
              { to: "/admin", label: "Overview" },
              { to: "/admin/players", label: "Players" },
              { to: "/admin/bets", label: "Bets & disputes" },
              { to: "/admin/transactions", label: "Coin history" },
              { to: "/admin/settings", label: "Settings" },
            ] as const
          ).map((item) => (
            <Link
              key={item.to}
              to={item.to}
              activeOptions={{ exact: true }}
              className="rounded-full px-3 py-2 text-sm font-bold hover:bg-accent data-[status=active]:bg-primary data-[status=active]:text-primary-foreground"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
      <Outlet />
    </div>
  ),
});
