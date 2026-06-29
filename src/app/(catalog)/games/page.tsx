import type { Metadata } from "next";
import { listPublishedGames, listCitiesWithPublishedGames } from "@/server/catalog/read";
import { CatalogView } from "@/components/catalog/catalog-view";

export const metadata: Metadata = {
  title: "Games — Veil",
  description: "Browse the outdoor AR city games you can play right now.",
};

export default async function GamesPage() {
  // Cities (for the filter controls) are awaited so the header + controls render
  // immediately. The games list is passed as a promise and streamed, so only the
  // card grid suspends behind its skeleton.
  const cities = await listCitiesWithPublishedGames();
  const gamesPromise = listPublishedGames();
  return <CatalogView cities={cities} gamesPromise={gamesPromise} />;
}
