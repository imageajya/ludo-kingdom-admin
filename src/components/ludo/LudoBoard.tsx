import { COLORS, HOME, SAFE_TRACK_INDEXES, type Color, type LudoState } from "@/lib/ludo/engine";
import { HOME_COLUMNS, TRACK_CELLS, YARD_ORIGIN, tokenPoint, yardSpot } from "@/lib/ludo/layout";

const FILL: Record<Color, string> = {
  red: "var(--ludo-red)",
  green: "var(--ludo-green)",
  yellow: "var(--ludo-yellow)",
  blue: "var(--ludo-blue)",
};
const SOFT: Record<Color, string> = {
  red: "var(--ludo-red-soft)",
  green: "var(--ludo-green-soft)",
  yellow: "var(--ludo-yellow-soft)",
  blue: "var(--ludo-blue-soft)",
};
const START_COLOR: Record<number, Color> = { 0: "red", 13: "green", 26: "yellow", 39: "blue" };
const LINE = "var(--board-line)";
const TRIANGLES: Record<Color, string> = {
  red: "6,6 6,9 7.5,7.5",
  green: "6,6 9,6 7.5,7.5",
  yellow: "9,6 9,9 7.5,7.5",
  blue: "6,9 9,9 7.5,7.5",
};

function Star({ x, y }: { x: number; y: number }) {
  const points: string[] = [];
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? 0.32 : 0.14;
    const angle = (Math.PI / 5) * i - Math.PI / 2;
    points.push(`${(x + radius * Math.cos(angle)).toFixed(3)},${(y + radius * Math.sin(angle)).toFixed(3)}`);
  }
  return <polygon points={points.join(" ")} fill="none" stroke={LINE} strokeWidth={0.05} opacity={0.55} />;
}

interface Props {
  state: LudoState;
  /** Token numbers of the player to move that can be chosen right now. */
  movable?: number[];
  onMove?: (token: number) => void;
  className?: string;
}

export function LudoBoard({ state, movable = [], onMove, className }: Props) {
  // Spread tokens that share a square so each stays visible.
  const groups = new Map<string, number>();
  const placed = state.players.flatMap((player, playerIndex) =>
    player.tokens.map((pos, token) => {
      const point = tokenPoint(player.color, token, pos);
      const key = pos === HOME ? `home-${player.color}` : `${point.x},${point.y}`;
      const order = groups.get(key) ?? 0;
      groups.set(key, order + 1);
      return { player, playerIndex, token, pos, point, key, order };
    }),
  );

  return (
    <svg
      viewBox="-0.2 -0.2 15.4 15.4"
      className={className}
      role="group"
      aria-label="Ludo board"
    >
      <rect x={-0.2} y={-0.2} width={15.4} height={15.4} rx={0.7} fill={LINE} />
      <rect x={0} y={0} width={15} height={15} rx={0.5} fill="var(--card)" />

      {COLORS.map((color) => {
        const [r0, c0] = YARD_ORIGIN[color];
        return (
          <g key={color}>
            <rect x={c0} y={r0} width={6} height={6} rx={0.5} fill={FILL[color]} />
            <rect x={c0 + 0.9} y={r0 + 0.9} width={4.2} height={4.2} rx={0.6} fill="var(--card)" />
            {[0, 1, 2, 3].map((t) => {
              const spot = yardSpot(color, t);
              return <circle key={t} cx={spot.x} cy={spot.y} r={0.55} fill={SOFT[color]} />;
            })}
          </g>
        );
      })}

      {TRACK_CELLS.map(([r, c], i) => {
        const startColor = START_COLOR[i];
        return (
          <g key={i}>
            <rect
              x={c}
              y={r}
              width={1}
              height={1}
              fill={startColor ? FILL[startColor] : "var(--card)"}
              stroke={LINE}
              strokeWidth={0.04}
            />
            {SAFE_TRACK_INDEXES.includes(i) && !startColor ? <Star x={c + 0.5} y={r + 0.5} /> : null}
          </g>
        );
      })}

      {COLORS.map((color) =>
        HOME_COLUMNS[color].map(([r, c]) => (
          <rect
            key={`${color}-${r}-${c}`}
            x={c}
            y={r}
            width={1}
            height={1}
            fill={FILL[color]}
            stroke={LINE}
            strokeWidth={0.04}
          />
        )),
      )}

      {COLORS.map((color) => (
        <polygon key={color} points={TRIANGLES[color]} fill={FILL[color]} stroke={LINE} strokeWidth={0.04} />
      ))}

      {placed.map(({ player, playerIndex, token, pos, point, key, order }) => {
        const count = groups.get(key) ?? 1;
        const spread = count > 1 ? 0.22 : 0;
        const dx = spread * (order % 2 === 0 ? -1 : 1);
        const dy = count > 2 ? spread * (order < 2 ? -1 : 1) : 0;
        const radius = count > 1 ? 0.27 : 0.36;
        const canMove = playerIndex === state.turn && movable.includes(token) && onMove !== undefined;
        const label = `${player.name} token ${token + 1}`;
        return (
          <g
            key={`${player.color}-${token}`}
            className="ludo-token"
            style={{ transform: `translate(${point.x + dx}px, ${point.y + dy}px)` }}
            data-testid={`token-${player.color}-${token}`}
            data-pos={pos}
            {...(canMove
              ? {
                  role: "button",
                  tabIndex: 0,
                  "aria-label": `Move ${label}`,
                  onClick: () => onMove(token),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onMove(token);
                    }
                  },
                  cursor: "pointer",
                }
              : { "aria-label": label })}
          >
            {canMove ? (
              <circle className="ludo-token-ring" r={radius + 0.14} fill="none" stroke={LINE} strokeWidth={0.09} />
            ) : null}
            <circle r={radius} fill={FILL[player.color]} stroke={LINE} strokeWidth={0.08} />
            <circle r={radius * 0.45} fill="var(--card)" opacity={0.85} />
          </g>
        );
      })}
    </svg>
  );
}
