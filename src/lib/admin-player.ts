import { z } from "zod";

export const playerReportInput = z.object({
  playerId: z.string().uuid(),
  page: z.number().int().min(1).max(100000),
  outcome: z.enum(["all", "won", "lost", "other"]),
  view: z.boolean(),
});
export type PlayerReportInput = z.infer<typeof playerReportInput>;
export type PlayerReport = {
  profile: { id: string; name: string; phone: string; createdAt: string; blocked: boolean; coins: number };
  totals: { credits: number; debits: number; transactions: number } | null;
  matches: { total: number; won: number; lost: number; cancelled: number; disputed: number; active: number } | null;
  transactions: { id: string; amount: number; balance_after: number; reason: string; note: string | null; challenge_id: string | null; created_at: string }[];
  matchTotal: number;
  history: { id: string; creator_id: string; opponent_id: string | null; creator_name: string; opponent_name: string | null; amount: number; status: string; game_type: string | null; winner_id: string | null; creator_claim: string | null; opponent_claim: string | null; creator_proof: string | null; opponent_proof: string | null; room_code: string | null; commission: number; net_coins: number; created_at: string; settled_at: string | null }[];
};
export function playerMatchOutcome(status: string, winnerId: string | null, playerId: string) {
  if (status === "completed" && winnerId) return winnerId === playerId ? "Won" : "Lost";
  if (status === "matched") return "In progress";
  if (status === "disputed") return "Under review";
  if (status === "cancelled") return "Cancelled";
  return status === "open" ? "Open" : "No winner recorded";
}
