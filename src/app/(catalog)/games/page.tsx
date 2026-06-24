import type { Metadata } from "next";
import { listPublishedGames, listCitiesWithPublishedGames } from "@/server/catalog/read";
import { CatalogView } from "@/components/catalog/catalog-view";

export const metadata: Metadata = {
  title: "Games — Veil",
  description: "Browse the outdoor AR city games you can play right now.",
};

export default async function GamesPage({
  searchParams,
}: {
  searchParams: Promise<{ city?: string }>;
}) {
  const { city } = await searchParams;
  const [games, cities] = await Promise.all([
    listPublishedGames({ cityId: city }),
    listCitiesWithPublishedGames(),
  ]);
  return <CatalogView games={games} cities={cities} activeCityId={city ?? null} />;
}
