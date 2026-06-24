import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedGame } from "@/server/catalog/read";
import { GameDetailView } from "@/components/catalog/game-detail-view";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const game = await getPublishedGame(id);
  if (!game) return { title: "Game not found — Veil" };
  return {
    title: `${game.title} — Veil`,
    description: game.synopsis ?? "An outdoor AR city game on Veil.",
  };
}

export default async function GameDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await getPublishedGame(id);
  if (!game) notFound();
  return <GameDetailView game={game} />;
}
