import { HOME, YARD, trackIndex, type Color } from "./engine";

export interface Point {
  x: number;
  y: number;
}

/** [row, col] of each of the 52 shared track squares on the 15x15 board, starting at red's start. */
function buildTrack(): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  for (let c = 1; c <= 5; c++) cells.push([6, c]);
  for (let r = 5; r >= 0; r--) cells.push([r, 6]);
  cells.push([0, 7]);
  for (let r = 0; r <= 5; r++) cells.push([r, 8]);
  for (let c = 9; c <= 14; c++) cells.push([6, c]);
  cells.push([7, 14]);
  for (let c = 14; c >= 9; c--) cells.push([8, c]);
  for (let r = 9; r <= 14; r++) cells.push([r, 8]);
  cells.push([14, 7]);
  for (let r = 14; r >= 9; r--) cells.push([r, 6]);
  for (let c = 5; c >= 0; c--) cells.push([8, c]);
  cells.push([7, 0]);
  cells.push([6, 0]);
  return cells;
}

export const TRACK_CELLS = buildTrack();

/** [row, col] of the five home-column squares, from the entrance towards the centre. */
export const HOME_COLUMNS: Record<Color, Array<[number, number]>> = {
  red: [1, 2, 3, 4, 5].map((c): [number, number] => [7, c]),
  green: [1, 2, 3, 4, 5].map((r): [number, number] => [r, 7]),
  yellow: [13, 12, 11, 10, 9].map((c): [number, number] => [7, c]),
  blue: [13, 12, 11, 10, 9].map((r): [number, number] => [r, 7]),
};

/** Top-left [row, col] of each 6x6 yard. */
export const YARD_ORIGIN: Record<Color, [number, number]> = {
  red: [0, 0],
  green: [0, 9],
  yellow: [9, 9],
  blue: [9, 0],
};

const HOME_POINT: Record<Color, Point> = {
  red: { x: 6.7, y: 7.5 },
  green: { x: 7.5, y: 6.7 },
  yellow: { x: 8.3, y: 7.5 },
  blue: { x: 7.5, y: 8.3 },
};

export function yardSpot(color: Color, token: number): Point {
  const [r0, c0] = YARD_ORIGIN[color];
  return { x: c0 + (token % 2 === 0 ? 2 : 4), y: r0 + (token < 2 ? 2 : 4) };
}

/** Centre of the square a token stands on, in board units (0-15). */
export function tokenPoint(color: Color, token: number, pos: number): Point {
  if (pos === YARD) return yardSpot(color, token);
  if (pos === HOME) return HOME_POINT[color];
  const square = trackIndex(color, pos);
  const cell = square !== null ? TRACK_CELLS[square] : HOME_COLUMNS[color][pos - 51];
  if (!cell) return HOME_POINT[color];
  return { x: cell[1] + 0.5, y: cell[0] + 0.5 };
}
