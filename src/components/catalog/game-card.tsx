"use client";

import Link from "next/link";
import { useT } from "@/components/language-provider";
import type { GameCard as GameCardData } from "@/lib/catalog";
import { PriceBadge } from "./price-badge";

export function GameCard({ game }: { game: GameCardData }) {
  const t = useT();
  return (
    <Link href={`/games/${game.id}`} className="cat-card">
      {game.cityName ? <span className="cat-city">{game.cityName}</span> : null}
      <h3>{game.title}</h3>
      {game.synopsis ? <p>{game.synopsis}</p> : <p />}
      <div className="cat-meta">
        {game.difficulty ? <span>{game.difficulty}</span> : null}
        {game.durationMinutes ? (
          <span>{t({ en: `${game.durationMinutes} min`, ro: `${game.durationMinutes} min` })}</span>
        ) : null}
        <span>{t({ en: `${game.stepCount} stops`, ro: `${game.stepCount} opriri` })}</span>
        {game.usesAr ? <span>{t({ en: "AR", ro: "AR" })}</span> : null}
      </div>
      <div className="cat-cardfoot">
        <PriceBadge price={game.price} />
      </div>
    </Link>
  );
}
