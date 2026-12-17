import type { Color, LudoState } from "@/lib/ludo/engine";
import { HOME } from "@/lib/ludo/engine";
import { cn } from "@/lib/utils";

export const COLOR_DOT: Record<Color, string> = {
  red: "bg-ludo-red",
  green: "bg-ludo-green",
  yellow: "bg-ludo-yellow",
  blue: "bg-ludo-blue",
};

export function PlayerList({ state, youId }: { state: LudoState; youId?: string }) {
  return (
    <ul className="grid gap-2">
      {state.players.map((player, i) => {
        const home = player.tokens.filter((p) => p === HOME).length;
        const active = state.winner === null && state.turn === i;
        return (
          <li
            key={player.id}
            className={cn(
              "grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border-2 bg-card px-3 py-2",
              active ? "border-primary" : "border-border",
            )}
          >
            <span className={cn("size-4 shrink-0 rounded-full border-2 border-board-line", COLOR_DOT[player.color])} />
            <span className="min-w-0 truncate font-semibold">
              {player.name}
              {youId === player.id ? " (you)" : ""}
              {player.isBot ? " · computer" : ""}
            </span>
            <span className="shrink-0 text-sm text-muted-foreground">
              {state.winner === i ? "Winner" : active ? "Playing" : `${home}/4 home`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
