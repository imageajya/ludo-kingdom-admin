import { z } from "zod";

export const gameCategories = [
  {
    id: "snake",
    name: "Snake & Ladder Games",

    games: [
      { name: "Classic Snake & Ladder" },
      { name: "Classic Snake & Ladder Ulta", note: "Loser gets the win" },
      { name: "Re-Roll Snake & Ladder", note: "Popular · Tokens start unlocked" },
      {
        name: "Re-Roll Snake & Ladder Ulta",
        note: "Popular · Tokens start unlocked · Loser gets the win",
      },
    ],
  },
  {
    id: "classic",
    name: "Classic Ludo Games",

    games: [
      { name: "Classic Ludo Full" },
      { name: "1 Goti Ludo Classic" },
      { name: "2 Goti Ludo Classic" },
      { name: "3 Goti Ludo Classic" },
      { name: "Classic Ludo Full (No Auto)" },
    ],
  },
  { id: "quick", name: "Quick Ludo Games", games: [{ name: "Ludo Quick Game" }] },
  {
    id: "ulta",
    name: "Ulta Ludo Games",

    games: [
      { name: "1 Goti Ludo Ulta" },
      { name: "2 Goti Ludo Ulta" },
      { name: "3 Goti Ludo Ulta" },
      { name: "Classic Ulta Ludo", note: "Loser gets the win" },
    ],
  },
  {
    id: "popular",
    name: "Popular Ludo Games",

    games: [
      { name: "Popular Ludo Full" },
      { name: "1 Goti Ludo Popular" },
      { name: "2 Goti Ludo Popular" },
      { name: "3 Goti Ludo Popular" },
      { name: "Popular Ulta Ludo", note: "Loser gets the win" },
    ],
  },
  {
    id: "team",
    name: "Team Ludo Games",

    games: [
      {
        name: "Classic Team game 2 vs 2",
        note: "1st winner only · Listed only; team matching unavailable",
      },
    ],
  },
];

export const availableGameTypes = gameCategories
  .filter((category) => category.id !== "team")
  .flatMap((category) => category.games.map((game) => game.name));
export const gameTypeSchema = z
  .string()
  .refine((value) => availableGameTypes.includes(value), "Select an available 1v1 game type");
