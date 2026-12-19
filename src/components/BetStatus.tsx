import { Badge } from "@/components/ui/badge";
import type { Database } from "@/integrations/supabase/types";

export type BetStatusValue = Database["public"]["Enums"]["challenge_status"];

const LABEL: Record<BetStatusValue, string> = {
  open: "Waiting for a player",
  matched: "In progress",
  disputed: "Admin is checking",
  completed: "Finished",
  cancelled: "Cancelled",
};

const STYLE: Record<BetStatusValue, string> = {
  open: "bg-ludo-yellow-soft text-foreground",
  matched: "bg-ludo-blue-soft text-foreground",
  disputed: "bg-ludo-red-soft text-foreground",
  completed: "bg-ludo-green-soft text-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

export function BetStatus({ status }: { status: BetStatusValue }) {
  return (
    <Badge variant="outline" className={`shrink-0 border-transparent ${STYLE[status]}`}>
      {LABEL[status]}
    </Badge>
  );
}

export function Coins({ value, className }: { value: number; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-semibold tabular-nums ${className ?? ""}`}
    >
      <span
        aria-hidden="true"
        className="inline-block size-3.5 shrink-0 rounded-full border-2 border-coin-foreground bg-coin"
      />
      {new Intl.NumberFormat("en-IN").format(value)}
    </span>
  );
}
