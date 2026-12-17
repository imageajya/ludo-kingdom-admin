import { cn } from "@/lib/utils";

const PIPS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]],
};

interface Props {
  value: number | null;
  /** Changes on every roll so the same number rolled twice still animates. */
  rollKey?: number | string;
  className?: string;
}

export function Dice({ value, rollKey, className }: Props) {
  const pips = value ? (PIPS[value] ?? []) : [];
  return (
    <svg
      key={rollKey}
      viewBox="0 0 100 100"
      role="img"
      aria-label={value ? `Dice shows ${value}` : "Dice not rolled yet"}
      className={cn("size-16 drop-shadow-md", value ? "dice-rolling" : "", className)}
    >
      <rect x={4} y={4} width={92} height={92} rx={20} fill="var(--card)" stroke="var(--board-line)" strokeWidth={5} />
      {pips.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r={9} fill="var(--board-line)" />
      ))}
      {!value ? (
        <text x={50} y={64} textAnchor="middle" fontSize={40} fontWeight={700} fill="var(--muted-foreground)">
          ?
        </text>
      ) : null}
    </svg>
  );
}
