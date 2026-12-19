import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getMyKycFn, submitKycFn } from "@/lib/kyc.functions";

export const Route = createFileRoute("/_authenticated/kyc")({
  head: () => ({
    meta: [{ title: "Complete KYC — Ludo Royale" }],
  }),
  component: KycPage,
});

function KycPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [idType, setIdType] = useState<"PAN" | "AADHAAR">("PAN");
  const [idNumber, setIdNumber] = useState("");

  const { data: existingKyc, isLoading } = useQuery({
    queryKey: ["my-kyc"],
    queryFn: () => getMyKycFn(),
  });

  const mutation = useMutation({
    mutationFn: () => submitKycFn({ data: { fullName, idType, idNumber } }),
    onSuccess: async () => {
      toast.success("KYC completed! You can now play and deposit.");
      await qc.invalidateQueries({ queryKey: ["my-kyc"] });
      void navigate({ to: "/lobby", replace: true });
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Could not submit KYC.");
    },
  });

  if (isLoading) {
    return <p className="p-6 text-sm text-muted-foreground">Checking KYC status...</p>;
  }

  if (existingKyc) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border-2 border-border bg-card p-6">
        <div className="flex items-center gap-2 text-ludo-green">
          <CheckCircle2 className="size-6" />
          <h1 className="text-2xl font-semibold">KYC Verified</h1>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          Registered Name: <strong className="text-foreground">{existingKyc.fullName}</strong>
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {existingKyc.idType}: <strong className="text-foreground">{existingKyc.idNumber}</strong>
        </p>
        <p className="mt-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
          Important: Deposits are only allowed from a bank/UPI account matching{" "}
          <strong>{existingKyc.fullName}</strong>. Depositing from another name may result in account
          block or suspension.
        </p>
        <Button className="mt-5 w-full" onClick={() => void navigate({ to: "/lobby" })}>
          Go to Lobby
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg">
      <div className="flex items-center gap-2">
        <ShieldCheck className="size-7 text-primary" />
        <h1 className="text-3xl font-semibold">Complete KYC</h1>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        KYC is mandatory before placing bets or accessing other pages. Use your exact legal name as
        per your Bank / UPI account.
      </p>

      <form
        className="mt-6 space-y-5 rounded-3xl border-2 border-border bg-card p-6"
        onSubmit={(e) => {
          e.preventDefault();
          mutation.mutate();
        }}
      >
        <div>
          <Label htmlFor="kyc-name">Full Name (as per Bank / UPI)</Label>
          <Input
            id="kyc-name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Enter your full legal name"
            minLength={3}
            required
            className="mt-1.5"
          />
        </div>

        <div>
          <Label>ID Type</Label>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <Button
              type="button"
              variant={idType === "PAN" ? "default" : "outline"}
              onClick={() => setIdType("PAN")}
            >
              PAN Card
            </Button>
            <Button
              type="button"
              variant={idType === "AADHAAR" ? "default" : "outline"}
              onClick={() => setIdType("AADHAAR")}
            >
              Aadhaar Card
            </Button>
          </div>
        </div>

        <div>
          <Label htmlFor="kyc-id">{idType === "PAN" ? "PAN Number" : "Aadhaar Number"}</Label>
          <Input
            id="kyc-id"
            value={idNumber}
            onChange={(e) => setIdNumber(e.target.value.toUpperCase())}
            placeholder={idType === "PAN" ? "ABCDE1234F" : "12-digit Aadhaar number"}
            minLength={8}
            maxLength={20}
            required
            className="mt-1.5"
          />
        </div>

        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-700 dark:text-amber-300">
          Warning: Deposits are only allowed from the same name as your KYC. Depositing from another
          name may lead to account block or suspension by admin.
        </p>

        <Button type="submit" className="w-full" disabled={mutation.isPending}>
          {mutation.isPending ? (
            <>
              <Loader2 className="mr-2 size-4 animate-spin" />
              Submitting KYC...
            </>
          ) : (
            "Submit KYC & Continue"
          )}
        </Button>
      </form>
    </div>
  );
}
