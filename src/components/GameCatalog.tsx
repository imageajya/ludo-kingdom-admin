import { useQuery } from "@tanstack/react-query";
import { gameCategories } from "@/lib/game-types";
import { getGameCatalogFn } from "@/lib/game-types.functions";
import { Dice5, Flame, Layers3, MoveDown, Rabbit, Users, Workflow } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const icons = [Workflow, Dice5, Rabbit, MoveDown, Flame, Users];

export function GameCatalog() {
  const { data: categories } = useQuery({
    queryKey: ["game-catalog"],
    queryFn: () => getGameCatalogFn(),
    initialData: gameCategories,
  });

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
        {categories.map((category, index) => {
          const Icon = icons[index] ?? Dice5;
          return (
            <AccordionItem key={category.id} value={category.id} className="last:border-b-0">
              <AccordionTrigger className="gap-3 px-4 hover:no-underline hover:bg-muted/60">
                <span className="flex min-w-0 flex-1 items-center gap-3">
                  <Icon className="size-5 shrink-0 text-game-tag" />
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
          );
        })}
      </Accordion>
      <p className="border-t border-border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
        Select a game type when creating your 1v1 challenge. Play happens in your external app; Team
        Ludo is list-only.
      </p>
    </section>
  );
}
