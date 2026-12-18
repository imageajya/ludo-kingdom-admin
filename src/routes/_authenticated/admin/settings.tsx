import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { settingsQuery } from "@/lib/queries";
import { updateSettingsFn } from "@/lib/admin.functions";
export const Route = createFileRoute("/_authenticated/admin/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Ludo Royale admin" },
      {
        name: "description",
        content: "Set minimum bet, commission, welcome bonus and announcements.",
      },
      { property: "og:title", content: "Ludo Royale settings" },
      { property: "og:description", content: "Site settings." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: Settings,
});
function Settings() {
  const { data: s } = useSuspenseQuery(settingsQuery);
  const qc = useQueryClient();
  const save = useServerFn(updateSettingsFn);
  const mutation = useMutation({
    mutationFn: save,
    onSuccess: () => {
      toast.success("Settings saved");
      void qc.invalidateQueries();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className="max-w-2xl">
      <h2 className="text-2xl font-semibold">Site settings</h2>
      <form
        className="mt-5 grid gap-5 rounded-3xl border-2 border-border bg-card p-6"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          mutation.mutate({
            data: {
              minBet: Number(f.get("minBet")),
              commissionPercent: Number(f.get("commission")),
              signupBonus: Number(f.get("bonus")),
              announcement: String(f.get("announcement") ?? ""),
            },
          });
        }}
      >
        <div>
          <label htmlFor="minBet" className="text-sm font-bold">
            Minimum bet (coins)
          </label>
          <Input
            id="minBet"
            name="minBet"
            type="number"
            min={50}
            max={1000000}
            defaultValue={s.min_bet}
            required
            className="mt-2"
          />
          <p className="mt-1 text-xs text-muted-foreground">Never less than 50 coins.</p>
        </div>
        <div>
          <label htmlFor="commission" className="text-sm font-bold">
            Platform commission (%)
          </label>
          <Input
            id="commission"
            name="commission"
            type="number"
            min={0}
            max={50}
            defaultValue={s.house_cut_percent}
            required
            className="mt-2"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            Deducted from both players' combined amount when a winner is paid.
          </p>
        </div>
        <div>
          <label htmlFor="bonus" className="text-sm font-bold">
            Welcome bonus (free coins)
          </label>
          <Input
            id="bonus"
            name="bonus"
            type="number"
            min={0}
            max={1000000}
            defaultValue={s.signup_bonus}
            required
            className="mt-2"
          />
          <p className="mt-1 text-xs text-muted-foreground">
            New players receive this when they join.
          </p>
        </div>
        <div>
          <label htmlFor="announcement" className="text-sm font-bold">
            Lobby announcement
          </label>
          <Input
            id="announcement"
            name="announcement"
            maxLength={200}
            defaultValue={s.announcement}
            className="mt-2"
          />
        </div>
        <Button variant="pop" size="xl" disabled={mutation.isPending}>
          Save settings
        </Button>
      </form>
    </div>
  );
}
