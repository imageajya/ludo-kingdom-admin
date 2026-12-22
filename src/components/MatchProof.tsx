import { useMutation } from "@tanstack/react-query";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
export function MatchProof({ path, label }: { path: string | null; label: string }) {
  const view = useMutation({
    mutationFn: async () => {
      if (!path) throw new Error("No screenshot submitted");
      const result = await supabase.storage.from("match-proofs").download(path);
      if (result.error) throw new Error("Could not open screenshot. Please try again.");
      return URL.createObjectURL(result.data);
    },
  });
  useEffect(() => {
    const url = view.data;
    return () => { if (url) URL.revokeObjectURL(url); };
  }, [view.data]);
  if (!path) return <p className="text-xs text-muted-foreground">{label}: no screenshot</p>;
  if (path.startsWith("tg:") || path.includes("/tg_")) {
    const fileId = path.startsWith("tg:")
      ? path.slice(3)
      : path.split("/tg_")[1]?.replace(/\.jpg$/, "") ?? "";
    const src = `/api/kyc-photo?fileId=${encodeURIComponent(fileId)}`;
    return (
      <div className="mt-3">
        <a href={src} target="_blank" rel="noopener noreferrer" className="block">
          <img
            src={src}
            alt={label}
            className="max-h-48 rounded-xl border border-border object-contain"
          />
        </a>
      </div>
    );
  }
  return (
    <div className="mt-3">
      <Button
        type="button"
        variant="outline"
        disabled={view.isPending}
        onClick={() => view.mutate()}
      >
        View {label}
      </Button>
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
