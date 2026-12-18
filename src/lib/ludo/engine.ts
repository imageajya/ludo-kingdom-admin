// Board geometry helpers for the decorative Ludo board. No game is played on the site.

export const COLORS = ["red", "green", "yellow", "blue"] as const;
export type Color = (typeof COLORS)[number];

export const YARD = -1;
export const LAST_TRACK_STEP = 50;
export const HOME = 56;
export const TRACK_LENGTH = 52;

const START_INDEX: Record<Color, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
/** Start squares and star squares. */
export const SAFE_TRACK_INDEXES: readonly number[] = [0, 8, 13, 21, 26, 34, 39, 47];

/** Steps travelled by each colour's four tokens (YARD, 0-55 or HOME). */
export type BoardTokens = Record<Color, number[]>;

/** Board track square (0-51) for a token still on the shared track, or null. */
export function trackIndex(color: Color, pos: number): number | null {
  if (pos < 0 || pos > LAST_TRACK_STEP) return null;
  return (START_INDEX[color] + pos) % TRACK_LENGTH;
}
