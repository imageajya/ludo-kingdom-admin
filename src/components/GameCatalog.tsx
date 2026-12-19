import { Dice5, Flame, Layers3, MoveDown, Rabbit, Users, Workflow } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const categories = [
  {
    id: "snake",
    name: "Snake & Ladder Games",
    icon: Workflow,
    games: [
      { name: "Classic Snake & Ladder" },
      { name: "Classic Snake & Ladder Ulta", note: "Loser gets the win" },
      { name: "Re-Roll Snake & Ladder", note: "Popular · Goti open milegi" },
      {
        name: "Re-Roll Snake & Ladder Ulta",
        note: "Popular · Goti open milegi · Loser gets the win",
      },
    ],
  },
  {
    id: "classic",
    name: "Classic Ludo Games",
    icon: Dice5,
    games: [
      { name: "Classic Ludo Full" },
      { name: "1 Goti Ludo Classic" },
      { name: "2 Goti Ludo Classic" },
      { name: "3 Goti Ludo Classic" },
      { name: "Classic Ludo Full (No Auto)" },
    ],
  },
  { id: "quick", name: "Quick Ludo Games", icon: Rabbit, games: [{ name: "Ludo Quick Game" }] },
  {
    id: "ulta",
    name: "Ulta Ludo Games",
    icon: MoveDown,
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
    icon: Flame,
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
    icon: Users,
    games: [
      {
        name: "Classic Team game 2 vs 2",
        note: "1st winner only · Listed only; team matching unavailable",
      },
    ],
  },
];

export function GameCatalog() {
  return (
    <section aria-labelledby="game-types-title" className="border border-border bg-card">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-4">
        <div>
          <h2
            id="game-types-title"
            className="flex items-center gap-2 font-sans text-lg font-extrabold"
          >
            <Layers3 className="size-5 text-primary" /> Game types
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Your favourite games, all in one place.
          </p>
        </div>
        <span className="shrink-0 rounded-sm bg-accent px-2 py-1 text-xs font-bold text-accent-foreground">
          20 variants
        </span>
      </div>
      <Accordion type="multiple" defaultValue={["classic", "quick"]}>
        {categories.map((category) => (
          <AccordionItem key={category.id} value={category.id} className="last:border-b-0">
            <AccordionTrigger className="gap-3 px-4 hover:no-underline hover:bg-muted/60">
              <span className="flex min-w-0 flex-1 items-center gap-3">
                <category.icon className="size-5 shrink-0 text-game-tag" />
                <span className="font-bold">{category.name}</span>
                <span className="ml-auto rounded-sm bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                  {category.games.length}
                </span>
              </span>
            </AccordionTrigger>
            <AccordionContent className="px-4 pb-3">
              <ul className="divide-y divide-border border-t border-border">
                {category.games.map((game) => (
                  <li key={game.name} className="py-3">
                    <span className="inline-block rounded-sm bg-game-tag px-2 py-1 text-sm font-semibold text-game-tag-foreground">
                      {game.name}
                    </span>
                    {"note" in game ? (
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {game.note}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
      <p className="border-t border-border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        Game types are a reference list. Challenges currently connect two players; play happens in
        your external Ludo app.
      </p>
    </section>
  );
}
