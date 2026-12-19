import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { CheckCircle2, Clock, Share2, ShieldCheck, User, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { RouteError, RouteNotFound } from "@/components/RouteStates";
import { getMyKycFn } from "@/lib/kyc.functions";
import { getReferralSummaryFn } from "@/lib/referrals.functions";
import { meQuery } from "@/lib/queries";

export const Route = createFileRoute("/_authenticated/profile")({
  loader: async ({ context }) => {
    await context.queryClient.ensureQueryData(meQuery);
  },
  head: () => ({
    meta: [{ title: "Profile — Ludo Royale" }],
  }),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: ProfilePage,
});

function ProfilePage() {
  const { data: me } = useSuspenseQuery(meQuery);
  const { data: kyc } = useQuery({
    queryKey: ["my-kyc"],
    queryFn: () => getMyKycFn(),
  });
  const { data: referral } = useQuery({
    queryKey: ["my-referrals"],
    queryFn: () => getReferralSummaryFn(),
  });

  const inviteCode = referral?.inviteCode ?? "";
  const referralUrl =
    typeof window !== "undefined" && inviteCode
      ? `${window.location.origin}/auth?invite=${inviteCode}&mode=register`
      : "";
  const whatsappText = encodeURIComponent(
    `Join me on Ludo Royale! Play Ludo & win coins: ${referralUrl}`,
  );
  const whatsappHref = `https://wa.me/?text=${whatsappText}`;

  return (
    <div className="mx-auto max-w-xl">
      <div className="flex items-center gap-3">
        <User className="size-7 text-primary" />
        <h1 className="text-3xl font-semibold">Your Profile</h1>
      </div>

      <div className="mt-6 space-y-4 rounded-3xl border-2 border-border bg-card p-6">
        <div>
          <p className="text-xs font-medium text-muted-foreground">Display Name</p>
          <p className="mt-0.5 text-lg font-bold">{me.displayName || "Player"}</p>
        </div>

        <div>
          <p className="text-xs font-medium text-muted-foreground">Phone Number</p>
          <p className="mt-0.5 text-base font-semibold">{me.phone || "Not linked"}</p>
        </div>

        <div className="grid grid-cols-2 gap-4 pt-2">
          <div className="rounded-2xl border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">Games Played</p>
            <p className="mt-1 text-xl font-bold">{me.gamesPlayed}</p>
          </div>
          <div className="rounded-2xl border border-border bg-background p-3">
            <p className="text-xs text-muted-foreground">Games Won</p>
            <p className="mt-1 text-xl font-bold">{me.gamesWon}</p>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          Name and phone number cannot be changed after registration.
        </p>
      </div>

      <div className="mt-6 rounded-3xl border-2 border-border bg-card p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="size-5 text-primary" />
            <h2 className="text-lg font-semibold">KYC Status</h2>
          </div>
          {kyc?.status === "APPROVED" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-ludo-green/15 px-3 py-1 text-xs font-bold text-ludo-green">
              <CheckCircle2 className="size-3.5" />
              Verified
            </span>
          ) : kyc?.status === "REJECTED" ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-destructive/15 px-3 py-1 text-xs font-bold text-destructive">
              <XCircle className="size-3.5" />
              Rejected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-600">
              <Clock className="size-3.5" />
              {kyc ? "Pending" : "Not Submitted"}
            </span>
          )}
        </div>

        {kyc ? (
          <div className="mt-3 space-y-1 text-sm text-muted-foreground">
            <p>
              KYC Name: <strong className="text-foreground">{kyc.fullName}</strong>
            </p>
            <p>
              {kyc.idType}: <strong className="text-foreground">{kyc.idNumber}</strong>
            </p>
          </div>
        ) : null}

        <Button variant="outline" className="mt-4 w-full" asChild>
          <Link to="/kyc">View KYC Details</Link>
        </Button>
      </div>

      <div className="mt-6 rounded-3xl border-2 border-border bg-card p-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Share2 className="size-5 text-ludo-green" />
            <h2 className="text-lg font-semibold">Refer & Earn 1%</h2>
          </div>
          <span className="rounded-full bg-ludo-green/15 px-3 py-1 text-xs font-bold text-ludo-green">
            {referral?.count ?? 0} Referrals
          </span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          You can refer and earn <strong>1%</strong> of your referral&apos;s winning, every time.
          Like if your player plays for <strong>10000</strong> and wins, you will get{" "}
          <strong>100</strong> as referral amount.
        </p>
        {inviteCode ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Your Invite Code: <strong className="font-mono text-foreground">{inviteCode}</strong>
          </p>
        ) : null}
        <Button className="mt-4 w-full bg-[#25D366] text-white hover:bg-[#1ebe5d]" asChild>
          <a href={whatsappHref} target="_blank" rel="noopener noreferrer">
            <Share2 className="mr-2 size-4" />
            Share via WhatsApp — Refer Now
          </a>
        </Button>
      </div>
    </div>
  );
}

