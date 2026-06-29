"use client";

import * as React from "react";
import { useT } from "@/components/language-provider";
import type { GameCard as GameCardData } from "@/lib/catalog";
import { CitySelect } from "./city-select";
import { GooeyInput } from "@/components/ui/gooey-input";
import { ParallaxGrid } from "./parallax-grid";
import { GamesGridSkeleton } from "./game-card-skeleton";

type City = { id: string; name: string };

export function CatalogView({
  cities,
  gamesPromise,
}: {
  cities: City[];
  gamesPromise: Promise<GameCardData[]>;
}) {
  const t = useT();
  const [cityId, setCityId] = React.useState("all");
  const [query, setQuery] = React.useState("");

  // Header + controls render immediately; only the card grid suspends, so the
  // skeleton applies to the cards alone.
  return (
    <section className="wrap">
      {/* Head + controls stay pinned below the site header; only the cards scroll. */}
      <div className="cat-sticky">
        <div className="cat-head">
          <p className="eyebrow">
            {t({ en: "Outdoor city mysteries", ro: "Mistere urbane în aer liber" })}
          </p>
          <h1>{t({ en: "Games", ro: "Jocuri" })}</h1>
          <p>
            {t({
              en: "Browse the city mysteries you can play right now.",
              ro: "Explorează misterele orașului pe care le poți juca acum.",
            })}
          </p>
        </div>
        <div className="cat-controls">
          <CitySelect cities={cities} value={cityId} onChange={setCityId} />
          <GooeyInput
            value={query}
            onValueChange={setQuery}
            placeholder={t({ en: "Search by name or city", ro: "Caută după nume sau oraș" })}
            classNames={{
              // Match the city-select (the catalog's input style): border-strong
              // border, surface bg, helper icon, l-primary border on hover/focus.
              trigger:
                "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--helper)] shadow-none ring-0 transition-colors hover:border-[var(--l-primary)] focus-within:border-[var(--l-primary)]",
              bubbleSurface:
                "border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--helper)] shadow-none ring-0",
              input: "text-[var(--l-fg)] placeholder:text-[var(--helper)]",
            }}
          />
        </div>
      </div>
      <React.Suspense fallback={<GamesGridSkeleton />}>
        <CatalogGrid gamesPromise={gamesPromise} cityId={cityId} query={query} />
      </React.Suspense>
    </section>
  );
}

/**
 * Resolves the streamed games list (suspends via `use` until it arrives, showing
 * the card skeleton), then filters it client-side by city + search query.
 */
function CatalogGrid({
  gamesPromise,
  cityId,
  query,
}: {
  gamesPromise: Promise<GameCardData[]>;
  cityId: string;
  query: string;
}) {
  const t = useT();
  const games = React.use(gamesPromise);

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return games.filter((g) => {
      const cityOk = cityId === "all" || g.cityId === cityId;
      const qOk =
        !q ||
        g.title.toLowerCase().includes(q) ||
        (g.cityName?.toLowerCase().includes(q) ?? false);
      return cityOk && qOk;
    });
  }, [games, cityId, query]);

  if (filtered.length === 0) {
    return (
      <p className="cat-empty">
        {games.length === 0
          ? t({ en: "No games here yet — check back soon.", ro: "Niciun joc aici încă — revino curând." })
          : t({ en: "No games match your search.", ro: "Niciun joc nu se potrivește căutării." })}
      </p>
    );
  }
  return <ParallaxGrid games={filtered} />;
}
