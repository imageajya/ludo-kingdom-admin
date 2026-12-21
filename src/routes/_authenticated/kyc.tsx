import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Clock, Loader2, ShieldCheck, XCircle } from "lucide-react";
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
  const [panNumber, setPanNumber] = useState("");
  const [aadhaarNumber, setAadhaarNumber] = useState("");
  const [panFront, setPanFront] = useState<string | null>(null);
  const [panBack, setPanBack] = useState<string | null>(null);
  const [aadhaarFront, setAadhaarFront] = useState<string | null>(null);
  const [aadhaarBack, setAadhaarBack] = useState<string | null>(null);

  function readImageFile(file: File | undefined, setter: (v: string | null) => void) {
    if (!file) {
      setter(null);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setter(typeof reader.result === "string" ? reader.result : null);
    reader.readAsDataURL(file);
  }

  const { data: existingKyc, isLoading } = useQuery({
    queryKey: ["my-kyc"],
    queryFn: () => getMyKycFn(),
  });

  const mutation = useMutation({
    mutationFn: () => {
      const photos = [panFront, panBack, aadhaarFront, aadhaarBack].filter(
        (p): p is string => Boolean(p),
      );
      if (photos.length < 4) {
        throw new Error("Please upload PAN Front, PAN Back, Aadhaar Front, and Aadhaar Back photos.");
      }
      return submitKycFn({
        data: { fullName, panNumber, aadhaarNumber, photosBase64: photos },
      });
    },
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

  if (existingKyc && existingKyc.status === "APPROVED") {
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

  if (existingKyc && existingKyc.status === "PENDING") {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border-2 border-border bg-card p-6">
        <div className="flex items-center gap-2 text-amber-600">
          <Clock className="size-6 animate-pulse" />
          <h1 className="text-2xl font-semibold">KYC Under Review</h1>
        </div>
        <p className="mt-3 text-sm text-muted-foreground">
          Your KYC details have been submitted and are waiting for admin approval. You will be able
          to access all pages and place bets once approved.
        </p>
        <div className="mt-4 space-y-1 rounded-xl border border-border bg-background p-3 text-sm">
          <p>
            Name: <strong>{existingKyc.fullName}</strong>
          </p>
          <p>
            {existingKyc.idType}: <strong>{existingKyc.idNumber}</strong>
          </p>
        </div>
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

      {existingKyc?.status === "REJECTED" ? (
        <div className="mt-4 flex items-start gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <XCircle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-bold">Your previous KYC was rejected.</p>
            {existingKyc.adminNote ? <p className="text-xs">{existingKyc.adminNote}</p> : null}
            <p className="text-xs">Please submit accurate details below.</p>
          </div>
        </div>
      ) : null}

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
          <Label htmlFor="pan-number">PAN Number</Label>
          <Input
            id="pan-number"
            value={panNumber}
            onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
            placeholder="ABCDE1234F"
            minLength={10}
            maxLength={10}
            required
            className="mt-1.5"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="pan-front">PAN Front Photo</Label>
            <Input
              id="pan-front"
              type="file"
              accept="image/*"
              required
              onChange={(e) => readImageFile(e.target.files?.[0], setPanFront)}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="pan-back">PAN Back Photo</Label>
            <Input
              id="pan-back"
              type="file"
              accept="image/*"
              required
              onChange={(e) => readImageFile(e.target.files?.[0], setPanBack)}
              className="mt-1.5"
            />
          </div>
        </div>

        <div>
          <Label htmlFor="aadhaar-number">Aadhaar Number</Label>
          <Input
            id="aadhaar-number"
            value={aadhaarNumber}
            onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, ""))}
            placeholder="12-digit Aadhaar number"
            minLength={12}
            maxLength={12}
            required
            className="mt-1.5"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="aadhaar-front">Aadhaar Front Photo</Label>
            <Input
              id="aadhaar-front"
              type="file"
              accept="image/*"
              required
              onChange={(e) => readImageFile(e.target.files?.[0], setAadhaarFront)}
              className="mt-1.5"
            />
          </div>
          <div>
            <Label htmlFor="aadhaar-back">Aadhaar Back Photo</Label>
            <Input
              id="aadhaar-back"
              type="file"
              accept="image/*"
              required
              onChange={(e) => readImageFile(e.target.files?.[0], setAadhaarBack)}
              className="mt-1.5"
            />
          </div>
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

