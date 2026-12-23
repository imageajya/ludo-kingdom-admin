import { useMutation } from "@tanstack/react-query";
import { useEffect } from "react";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { telegramProof } from "@/lib/match-proof";
import { getTelegramMatchProofFn } from "@/lib/match-proof.functions";
export function MatchProof({ path, label, betId }: { path: string | null; label: string; betId?: string }) {
  const fetchTelegram = useServerFn(getTelegramMatchProofFn);
  const proof = path ? telegramProof(path) : null;
  const view = useMutation({
    mutationFn: async () => {
      if (!path) throw new Error("No screenshot submitted");
      if (proof?.fileId) {
        const matchId = betId ?? path.split("/")[1];
        if (!matchId) throw new Error("Could not find the match for this screenshot.");
        return fetchTelegram({ data: { betId: matchId, path } });
      }
      const result = await supabase.storage.from("match-proofs").download(path);
      if (result.error) throw new Error("Could not open screenshot. Please try again.");
      return URL.createObjectURL(result.data);
    },
  });
  useEffect(() => {
    const url = view.data;
    return () => { if (url?.startsWith("blob:")) URL.revokeObjectURL(url); };
  }, [view.data]);
  if (!path) return <p className="text-xs text-muted-foreground">{label}: no screenshot</p>;
  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center gap-2"><Button
        type="button"
        variant="outline"
        disabled={view.isPending}
        onClick={() => view.mutate()}
      >
        View {label}
      </Button>
      {proof?.uploadedAt ? <time dateTime={proof.uploadedAt} className="text-xs text-muted-foreground">
        Uploaded: {new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true }).format(new Date(proof.uploadedAt))} IST
      </time> : <span className="text-xs text-muted-foreground">Upload time not recorded</span>}
      </div>
      {view.error && (
        <p role="alert" className="mt-2 text-sm text-destructive">
          {view.error.message}
        </p>
      )}
      {view.data && (
        <a href={view.data} target="_blank" rel="noopener noreferrer" className="mt-3 block">
          <img
            src={view.data}
            alt={label}
            width={480}
            height={360}
            loading="lazy"
            className="aspect-[4/3] w-full max-w-md rounded-sm border border-border object-contain"
          />
        </a>
      )}
    </div>
  );
}
