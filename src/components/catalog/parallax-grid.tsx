import type { GameCard as GameCardData } from "@/lib/catalog";
import { GameCard } from "./game-card";

/**
 * Responsive game-card grid: 1 column on phones, 2 on small tablets, 3 on big
 * tablets / small laptops, 4 on big laptops and up (columns set in catalog.css).
 */
export function ParallaxGrid({ games }: { games: GameCardData[] }) {
  return (
    <div className="cat-parallax">
      {games.map((g) => (
        <GameCard key={g.id} game={g} />
      ))}
    </div>
  );
}
