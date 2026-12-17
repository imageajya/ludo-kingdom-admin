// Pure Ludo rules, shared by the practice game (browser) and online rooms (server).

export const COLORS = ["red", "green", "yellow", "blue"] as const;
export type Color = (typeof COLORS)[number];

export const YARD = -1;
export const LAST_TRACK_STEP = 50;
export const HOME = 56;
export const TRACK_LENGTH = 52;

const START_INDEX: Record<Color, number> = { red: 0, green: 13, yellow: 26, blue: 39 };
/** Start squares and star squares: tokens here cannot be captured. */
export const SAFE_TRACK_INDEXES: readonly number[] = [0, 8, 13, 21, 26, 34, 39, 47];

export interface LudoPlayer {
  id: string;
  name: string;
  color: Color;
  isBot: boolean;
  tokens: number[];
}

export interface LudoState {
  players: LudoPlayer[];
  turn: number;
  phase: "roll" | "move";
  dice: number | null;
  sixes: number;
  winner: number | null;
  lastEvent: string;
}

export interface Seat {
  id: string;
  name: string;
  isBot?: boolean;
}

const COLORS_BY_COUNT: Record<number, Color[]> = {
  2: ["red", "yellow"],
  3: ["red", "green", "yellow"],
  4: ["red", "green", "yellow", "blue"],
};

export function createGame(seats: Seat[]): LudoState {
  const colors = COLORS_BY_COUNT[seats.length];
  if (!colors) throw new Error("Ludo needs 2 to 4 players");
  const players = seats.map((seat, i): LudoPlayer => {
    const color = colors[i];
    if (!color) throw new Error("Ludo needs 2 to 4 players");
    return {
      id: seat.id,
      name: seat.name,
      color,
      isBot: seat.isBot ?? false,
      tokens: [YARD, YARD, YARD, YARD],
    };
  });
  const first = players[0];
  return {
    players,
    turn: 0,
    phase: "roll",
    dice: null,
    sixes: 0,
    winner: null,
    lastEvent: `${first ? first.name : "Red"} rolls first`,
  };
}

/** Board track square (0-51) for a token still on the shared track, or null. */
export function trackIndex(color: Color, pos: number): number | null {
  if (pos < 0 || pos > LAST_TRACK_STEP) return null;
  return (START_INDEX[color] + pos) % TRACK_LENGTH;
}

function currentPlayer(state: LudoState): LudoPlayer {
  const player = state.players[state.turn];
  if (!player) throw new Error("Invalid turn");
  return player;
}

function targetOf(pos: number, dice: number): number | null {
  if (pos === HOME) return null;
  if (pos === YARD) return dice === 6 ? 0 : null;
  const next = pos + dice;
  return next <= HOME ? next : null;
}

/** Token numbers (0-3) the current player may move with the rolled dice. */
export function legalMoves(state: LudoState): number[] {
  if (state.winner !== null || state.phase !== "move" || state.dice === null) return [];
  const dice = state.dice;
  const moves: number[] = [];
  currentPlayer(state).tokens.forEach((pos, i) => {
    if (targetOf(pos, dice) !== null) moves.push(i);
  });
  return moves;
}

function clone(state: LudoState): LudoState {
  return { ...state, players: state.players.map((p) => ({ ...p, tokens: [...p.tokens] })) };
}

function passTurn(state: LudoState, event: string): LudoState {
  const next = (state.turn + 1) % state.players.length;
  return { ...state, turn: next, phase: "roll", sixes: 0, lastEvent: event };
}

export function applyRoll(input: LudoState, value: number): LudoState {
  if (input.winner !== null) throw new Error("The game is over");
  if (input.phase !== "roll") throw new Error("Move a token first");
  if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error("Invalid dice value");

  const state = clone(input);
  const player = currentPlayer(state);
  state.dice = value;
  state.sixes = value === 6 ? state.sixes + 1 : 0;

  if (state.sixes === 3) {
    return passTurn(state, `${player.name} rolled three sixes in a row and loses the turn`);
  }

  state.phase = "move";
  const moves = legalMoves(state);
  if (moves.length === 0) {
    if (value === 6) {
      return { ...state, phase: "roll", lastEvent: `${player.name} rolled a 6 but cannot move` };
    }
    return passTurn(state, `${player.name} rolled a ${value} and cannot move`);
  }

  // When every option is the same square (or there is only one), move straight away.
  const positions = new Set(moves.map((i) => player.tokens[i]));
  const only = moves[0];
  if (positions.size === 1 && only !== undefined) {
    return applyMove(state, only);
  }

  state.lastEvent = `${player.name} rolled a ${value}`;
  return state;
}

export function applyMove(input: LudoState, token: number): LudoState {
  if (input.winner !== null) throw new Error("The game is over");
  if (!legalMoves(input).includes(token)) throw new Error("That token cannot move");

  const state = clone(input);
  const player = currentPlayer(state);
  const dice = state.dice ?? 0;
  const from = player.tokens[token] ?? YARD;
  const to = targetOf(from, dice);
  if (to === null) throw new Error("That token cannot move");
  player.tokens[token] = to;

  let captured = 0;
  const square = trackIndex(player.color, to);
  if (square !== null && !SAFE_TRACK_INDEXES.includes(square)) {
    for (const other of state.players) {
      if (other === player) continue;
      other.tokens = other.tokens.map((pos) => {
        if (trackIndex(other.color, pos) === square) {
          captured += 1;
          return YARD;
        }
        return pos;
      });
    }
  }

  const reachedHome = to === HOME;
  let event = `${player.name} rolled a ${dice}`;
  if (from === YARD) event += " and brought a token out";
  if (captured > 0) event += " and sent a rival back home";
  if (reachedHome) event += " and got a token home";

  if (player.tokens.every((pos) => pos === HOME)) {
    return { ...state, winner: state.turn, phase: "roll", lastEvent: `${player.name} wins the game!` };
  }

  if (dice === 6 || captured > 0 || reachedHome) {
    return {
      ...state,
      phase: "roll",
      sixes: dice === 6 ? state.sixes : 0,
      lastEvent: `${event} — roll again`,
    };
  }
  return passTurn(state, event);
}

/** Picks the token a computer player moves. */
export function chooseBotMove(state: LudoState): number | null {
  const moves = legalMoves(state);
  const player = currentPlayer(state);
  const dice = state.dice ?? 0;
  let best: number | null = null;
  let bestScore = -Infinity;
  for (const token of moves) {
    const from = player.tokens[token] ?? YARD;
    const to = targetOf(from, dice);
    if (to === null) continue;
    let score = to;
    const square = trackIndex(player.color, to);
    if (to === HOME) score += 80;
    if (from === YARD) score += 60;
    if (square !== null) {
      if (SAFE_TRACK_INDEXES.includes(square)) {
        score += 25;
      } else if (
        state.players.some(
          (other) =>
            other !== player && other.tokens.some((pos) => trackIndex(other.color, pos) === square),
        )
      ) {
        score += 100;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      best = token;
    }
  }
  return best;
}

/** A fair 1-6 roll. */
export function randomDice(): number {
  const buf = new Uint32Array(1);
  let value = 0;
  do {
    crypto.getRandomValues(buf);
    value = buf[0] ?? 0;
  } while (value >= 4294967292); // drop the tail so every face is equally likely
  return (value % 6) + 1;
}
