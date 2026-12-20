import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { z } from "zod";

import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { getBlackSmsSettingsFn } from "./blacksms.functions";

export const blackSmsSettingsQuery = queryOptions({
  queryKey: ["admin", "blacksms-settings"],
  queryFn: () => getBlackSmsSettingsFn(),
  staleTime: 0,
});

export const PAGE_SIZE = 20;
type BetStatusValue = Database["public"]["Enums"]["challenge_status"];

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

const BET_COLUMNS =
  "id, amount, game_type, status, creator_id, opponent_id, creator_claim, opponent_claim, creator_proof, opponent_proof, winner_id, commission, created_at, matched_at, settled_at";

// Only display names for challenges the caller can see; never read rival profiles.
async function withPlayerNames<T extends { id: string; opponent_id: string | null }>(rows: T[]) {
  if (!rows.length) return [];
  const names =
    check(
      await supabase.rpc("challenge_player_names", { _challenge_ids: rows.map((r) => r.id) }),
    ) ?? [];
  const byId = new Map(names.map((n) => [n.challenge_id, n]));
  return rows.map((r) => ({
    ...r,
    creator: { display_name: byId.get(r.id)?.creator_name ?? "Player" },
    opponent: r.opponent_id ? { display_name: byId.get(r.id)?.opponent_name ?? "Player" } : null,
  }));
}

export const meQuery = queryOptions({
  queryKey: ["me"],
  queryFn: async () => {
    const { data: auth } = await supabase.auth.getUser();
    const user = auth.user;
    if (!user) throw new Error("Not signed in");
    const [profile, wallet, roles] = await Promise.all([
      supabase
        .from("profiles")
        .select("id, display_name, games_played, games_won, is_blocked")
        .eq("id", user.id)
        .maybeSingle(),
      supabase.from("wallets").select("coins").eq("user_id", user.id).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", user.id),
    ]);
    const row = check(profile);
    if (!row) throw new Error("Your account is still being set up. Please reload.");
    return {
      id: user.id,
      email: user.email ?? "",
      phone: user.phone ?? "",
      displayName: row.display_name,
      gamesPlayed: row.games_played,
      gamesWon: row.games_won,
      isBlocked: row.is_blocked,
      coins: check(wallet)?.coins ?? 0,
      isAdmin: (check(roles) ?? []).some((r) => r.role === "admin"),
    };
  },
});

export const settingsQuery = queryOptions({
  queryKey: ["settings"],
  queryFn: async () => {
    const row = check(await supabase.rpc("player_settings"))?.[0];
    if (!row) throw new Error("Site settings are unavailable");
    return row;
  },
});

export const openBetsQuery = queryOptions({
  queryKey: ["bets", "open"],
  queryFn: async () =>
    withPlayerNames(
      check(
        await supabase
          .from("challenges")
          .select(BET_COLUMNS)
          .eq("status", "open")
          .order("created_at", { ascending: false })
          .order("id")
          .limit(50),
      ) ?? [],
    ),
  refetchInterval: 5000,
});

export const myBetsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["bets", "mine", userId],
    queryFn: async () =>
      withPlayerNames(
        check(
          await supabase
            .from("challenges")
            .select(BET_COLUMNS)
            .or(`creator_id.eq.${userId},opponent_id.eq.${userId}`)
            .order("created_at", { ascending: false })
            .order("id")
            .limit(30),
        ) ?? [],
      ),
    refetchInterval: 5000,
  });

export const betQuery = (betId: string) =>
  queryOptions({
    queryKey: ["bet", betId],
    queryFn: async () => {
      const [bet, code] = await Promise.all([
        supabase.from("challenges").select(BET_COLUMNS).eq("id", betId).maybeSingle(),
        supabase
          .from("challenge_room_codes")
          .select("room_code")
          .eq("challenge_id", betId)
          .maybeSingle(),
      ]);
      const row = check(bet);
      if (!row) throw notFound();
      const named = await withPlayerNames([row]);
      return { ...row, ...named[0], roomCode: check(code)?.room_code ?? null };
    },
    refetchInterval: 8000,
  });

export const leaderboardQuery = queryOptions({
  queryKey: ["leaderboard"],
  queryFn: async () => check(await supabase.rpc("player_rankings")),
});

export const myTransactionsQuery = (userId: string) =>
  queryOptions({
    queryKey: ["transactions", "mine", userId],
    queryFn: async () =>
      check(
        await supabase
          .from("coin_transactions")
          .select("id, amount, balance_after, reason, note, created_at")
          .eq("user_id", userId)
          .order("created_at", { ascending: false })
          .order("id")
          .limit(50),
      ),
  });

// ---- Admin ----

export interface AdminStats {
  players: number;
  new_players_7d: number;
  blocked: number;
  coins_in_wallets: number;
  coins_in_bets: number;
  bets_total: number;
  bets_open: number;
  bets_matched: number;
  bets_disputed: number;
  bets_completed: number;
  commission: number;
  daily: Array<{ day: string; bets: number }>;
}

export const adminStatsQuery = queryOptions({
  queryKey: ["admin", "stats"],
  queryFn: async () => check(await supabase.rpc("admin_stats")) as unknown as AdminStats,
});

function pageRange(page: number): [number, number] {
  const from = (Math.max(1, page) - 1) * PAGE_SIZE;
  return [from, from + PAGE_SIZE - 1];
}

export const adminPlayersQuery = (search: string, page: number) =>
  queryOptions({
    queryKey: ["admin", "players", search, page],
    queryFn: async () => {
      const result = await supabase.rpc("admin_search_players", {
        _search: search.trim(),
        _page: Math.max(1, Math.floor(page)),
      });
      return z.object({
        rows: z.array(z.object({
          id: z.string(),
          display_name: z.string(),
          phone: z.string(),
          games_played: z.number(),
          games_won: z.number(),
          is_blocked: z.boolean(),
          created_at: z.string(),
          wallets: z.object({ coins: z.number() }),
        })),
        total: z.number(),
        adminIds: z.array(z.string()),
      }).parse(check(result));
    },
  });

export const adminBetsQuery = (status: BetStatusValue | "all", page: number, roomCode = "") =>
  queryOptions({
    queryKey: ["admin", "bets", status, page, roomCode],
    queryFn: async () => {
      const [from, to] = pageRange(page);
      const cleanRoom = roomCode.trim().replace(/[%_,()]/g, "");
      let matchingIds: string[] | null = null;
      if (cleanRoom) {
        const { data: roomRows } = await supabase
          .from("challenge_room_codes")
          .select("challenge_id")
          .ilike("room_code", `%${cleanRoom}%`)
          .limit(50);
        matchingIds = (roomRows ?? []).map((r) => r.challenge_id);
        if (matchingIds.length === 0) {
          return { rows: [], total: 0 };
        }
      }
      let query = supabase
        .from("challenges")
        .select(`${BET_COLUMNS}, challenge_room_codes(room_code)`, { count: "exact" })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to);
      if (status !== "all") query = query.eq("status", status);
      if (matchingIds) query = query.in("id", matchingIds);
      const result = await query;
      if (result.error) throw new Error(result.error.message);
      return { rows: await withPlayerNames(result.data ?? []), total: result.count ?? 0 };
    },
  });

export const adminTransactionsQuery = (page: number) =>
  queryOptions({
    queryKey: ["admin", "transactions", page],
    queryFn: async () => {
      const [from, to] = pageRange(page);
      const result = await supabase
        .from("coin_transactions")
        .select("id, amount, balance_after, reason, note, created_at, profiles(display_name)", {
          count: "exact",
        })
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to);
      if (result.error) throw new Error(result.error.message);
      return { rows: result.data, total: result.count ?? 0 };
    },
  });

export const recentChallengesQuery = queryOptions({
  queryKey: ["recent-challenges"],
  queryFn: async () => check(await supabase.rpc("recent_challenges")) ?? [],
  refetchInterval: 5000,
});
export const publicContactQuery = queryOptions({
  queryKey: ["public-contact"],
  queryFn: async () => check(await supabase.rpc("public_contact")),
});
