import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { AppShell } from "@/components/AppShell";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { supabase } from "@/integrations/supabase/client";
import { meQuery, settingsQuery } from "@/lib/queries";
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
  },
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(meQuery),
      context.queryClient.ensureQueryData(settingsQuery),
    ]);
  },
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
});
