import { describe, expect, it } from "vitest";

import {
  HOME,
  YARD,
  applyMove,
  applyRoll,
  createGame,
  legalMoves,
  type LudoState,
} from "@/lib/ludo/engine";

function game(tokens: number[][]): LudoState {
  const state = createGame(tokens.map((_, i) => ({ id: `p${i}`, name: `P${i}` })));
  state.players.forEach((p, i) => {
    p.tokens = [...(tokens[i] ?? [])];
  });
  return state;
}

describe("Ludo rules", () => {
  it("keeps tokens in the yard unless a 6 is rolled", () => {
    const after = applyRoll(game([[YARD, YARD, YARD, YARD], [YARD, YARD, YARD, YARD]]), 4);
    expect(after.players[0]?.tokens).toEqual([YARD, YARD, YARD, YARD]);
    expect(after.turn).toBe(1);
  });

  it("brings a token out on a 6 and gives another roll", () => {
    const after = applyRoll(game([[YARD, YARD, YARD, YARD], [YARD, YARD, YARD, YARD]]), 6);
    expect(after.players[0]?.tokens.filter((p) => p === 0)).toHaveLength(1);
    expect(after.turn).toBe(0);
    expect(after.phase).toBe("roll");
  });

  it("sends a captured rival back to the yard and gives another roll", () => {
    // Red at step 1 (square 1); yellow at step 30 stands on square (26 + 30) % 52 = 4.
    const rolled = applyRoll(game([[1, 20, YARD, YARD], [30, YARD, YARD, YARD]]), 3);
    expect(rolled.phase).toBe("move");
    const after = applyMove(rolled, 0);
    expect(after.players[1]?.tokens[0]).toBe(YARD);
    expect(after.turn).toBe(0);
  });

  it("does not capture on a star square", () => {
    // Square 8 is a star: red step 8, yellow step 34 ((26 + 34) % 52 = 8).
    const rolled = applyRoll(game([[5, 20, YARD, YARD], [34, YARD, YARD, YARD]]), 3);
    const after = applyMove(rolled, 0);
    expect(after.players[1]?.tokens[0]).toBe(34);
    expect(after.turn).toBe(1);
  });

  it("needs an exact roll to reach home", () => {
    const rolled = applyRoll(game([[54, 10, HOME, HOME], [YARD, YARD, YARD, YARD]]), 5);
    // Only the token at step 10 may move, so it moves automatically.
    expect(rolled.players[0]?.tokens).toEqual([54, 15, HOME, HOME]);
    const state = game([[54, 10, HOME, HOME], [YARD, YARD, YARD, YARD]]);
    state.phase = "move";
    state.dice = 2;
    expect(legalMoves(state)).toEqual([0, 1]);
  });

  it("ends the turn on a third 6 in a row", () => {
    let state = game([[10, 20, YARD, YARD], [YARD, YARD, YARD, YARD]]);
    state = applyMove(applyRoll(state, 6), 0);
    state = applyMove(applyRoll(state, 6), 0);
    state = applyRoll(state, 6);
    expect(state.turn).toBe(1);
    expect(state.players[0]?.tokens[0]).toBe(22);
  });

  it("declares the winner when all four tokens are home", () => {
    const after = applyRoll(game([[55, HOME, HOME, HOME], [3, YARD, YARD, YARD]]), 1);
    expect(after.winner).toBe(0);
  });
});
