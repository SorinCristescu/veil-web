"use client";

import Image from "next/image";
import Link from "next/link";
import { useT } from "@/components/language-provider";
import type { GameCard as GameCardData } from "@/lib/catalog";
import { PriceBadge } from "./price-badge";

export function GameCard({ game }: { game: GameCardData }) {
  const t = useT();
  return (
    <Link href={`/games/${game.id}`} className="cat-card">
      <div className="cat-card-bg" aria-hidden />
      {game.coverImageUrl ? (
        <Image
          className="cat-card-img"
          src={game.coverImageUrl}
          alt={game.coverAlt ?? game.title}
          fill
          sizes="(max-width: 560px) 100vw, (max-width: 900px) 50vw, 33vw"
        />
      ) : null}
      <div className="cat-card-scrim" aria-hidden />
      <div className="cat-card-price">
        <PriceBadge price={game.price} />
      </div>
      <div className="cat-card-body">
        {game.cityName ? <span className="cat-city">{game.cityName}</span> : null}
        <h3>{game.title}</h3>
        <div className="cat-meta">
          {game.difficulty ? <span>{game.difficulty}</span> : null}
          {game.durationMinutes ? <span>{`${game.durationMinutes} min`}</span> : null}
          <span>{t({ en: `${game.stepCount} stops`, ro: `${game.stepCount} opriri` })}</span>
          {game.usesAr ? <span>{t({ en: "AR", ro: "AR" })}</span> : null}
        </div>
      </div>
    </Link>
  );
}
