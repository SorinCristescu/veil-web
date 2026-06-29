"use client";

import Image from "next/image";
import Link from "next/link";
import { useT } from "@/components/language-provider";
import { formatPrice, type PublicGameDetail } from "@/lib/catalog";
import { PriceBadge } from "./price-badge";

export function GameDetailView({ game }: { game: PublicGameDetail }) {
  const t = useT();
  const ctaLabel = game.price
    ? t({ en: `Buy ${formatPrice(game.price)}`, ro: `Cumpără ${formatPrice(game.price)}` })
    : t({ en: "Play", ro: "Joacă" });

  return (
    <section className="wrap cat-detail">
      {game.coverImageUrl ? (
        <div className="cat-detail-cover">
          <Image
            src={game.coverImageUrl}
            alt={game.coverAlt ?? game.title}
            fill
            sizes="(max-width: 820px) 100vw, 820px"
            className="cat-detail-cover-img"
            priority
          />
        </div>
      ) : null}
      {game.cityName ? <span className="cat-city">{game.cityName}</span> : null}
      <h1>{game.title}</h1>
      {game.synopsis ? <p className="cat-synopsis">{game.synopsis}</p> : null}

      <div className="cat-meta">
        {game.difficulty ? <span>{game.difficulty}</span> : null}
        {game.theme ? <span>{game.theme}</span> : null}
        {game.durationMinutes ? <span>{`${game.durationMinutes} min`}</span> : null}
        <span>{t({ en: `${game.stepCount} stops`, ro: `${game.stepCount} opriri` })}</span>
        {game.usesAr ? <span>{t({ en: "Augmented reality", ro: "Realitate augmentată" })}</span> : null}
      </div>

      <div className="cat-notes">
        {game.safetyNotes ? (
          <div className="cat-note">
            <h4>{t({ en: "Safety", ro: "Siguranță" })}</h4>
            <p>{game.safetyNotes}</p>
          </div>
        ) : null}
        {game.accessibilityNotes ? (
          <div className="cat-note">
            <h4>{t({ en: "Accessibility", ro: "Accesibilitate" })}</h4>
            <p>{game.accessibilityNotes}</p>
          </div>
        ) : null}
      </div>

      <div className="cat-cta">
        <Link href={`/checkout/${game.id}`} className="btn btn-primary">
          {ctaLabel}
        </Link>
        <PriceBadge price={game.price} />
      </div>
    </section>
  );
}
