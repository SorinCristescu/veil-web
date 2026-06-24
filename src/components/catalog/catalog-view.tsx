"use client";

import { useT } from "@/components/language-provider";
import type { GameCard as GameCardData } from "@/lib/catalog";
import { GameCard } from "./game-card";
import { CityFilter } from "./city-filter";

type City = { id: string; name: string };

export function CatalogView({
  games,
  cities,
  activeCityId,
}: {
  games: GameCardData[];
  cities: City[];
  activeCityId: string | null;
}) {
  const t = useT();
  return (
    <section className="wrap">
      <div className="cat-head">
        <h1>{t({ en: "Games", ro: "Jocuri" })}</h1>
        <p>
          {t({
            en: "Browse the city mysteries you can play right now.",
            ro: "Explorează misterele orașului pe care le poți juca acum.",
          })}
        </p>
      </div>
      <CityFilter cities={cities} activeCityId={activeCityId} />
      {games.length === 0 ? (
        <p className="cat-empty">
          {t({ en: "No games here yet — check back soon.", ro: "Niciun joc aici încă — revino curând." })}
        </p>
      ) : (
        <div className="cat-grid">
          {games.map((g) => (
            <GameCard key={g.id} game={g} />
          ))}
        </div>
      )}
    </section>
  );
}
