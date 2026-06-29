import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { getCurrentUser } from "@/server/auth/roles";
import { getGameForCreator } from "@/server/authoring/read";
import { readSpec } from "@/server/authoring/spec";
import { db } from "@/server/db/client";
import { cities } from "@/server/db/schema";
import { CreationWorkspace, type WorkspaceSpec } from "@/components/dashboard/creation-workspace";

export default async function GameWorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) notFound();

  let game;
  let spec;
  try {
    [game, spec] = await Promise.all([getGameForCreator(id, user.clerkId), readSpec(id, user.clerkId)]);
  } catch {
    notFound();
  }

  const [city] = await db.select({ name: cities.name }).from(cities).where(eq(cities.id, game.cityId));

  const workspaceSpec: WorkspaceSpec | null = spec
    ? {
        status: spec.status,
        brief: spec.brief ? { city: spec.brief.city, theme: spec.brief.theme } : null,
        area: spec.brief?.area?.center
          ? { center: spec.brief.area.center, radiusM: spec.brief.area.radiusM ?? 800 }
          : null,
        places: (spec.places ?? []).map((p) => ({
          id: p.id,
          name: p.name,
          coords: p.coords,
          storyPotential: p.storyPotential,
          category: p.category,
          osmId: p.refs?.osmId,
          wikidataId: p.refs?.wikidataId,
          selected: !!p.selected,
          verification: p.verification,
          researched: (p.facts?.length ?? 0) > 0,
          facts: (p.facts ?? []).map((f) => ({ text: f.text, sourceUrl: f.source?.ref })),
          imageUrl: p.imagery?.find((i) => i.url)?.url,
        })),
        targetSteps: spec.brief?.targetSteps ?? 6,
        build: {
          difficulty: spec.brief?.difficulty ?? 3,
          targetDurationMin: spec.brief?.targetDurationMin ?? 90,
          tone: spec.brief?.tone ?? "",
          brandVoice: spec.brief?.brandVoice ?? "",
        },
        startPoint: spec.brief?.startPoint
          ? { coords: spec.brief.startPoint, name: spec.brief.startPointName ?? "Start" }
          : null,
        narrative: spec.narrative ?? null,
        steps: spec.steps ?? null,
        qa: spec.qa ?? null,
        chat: spec.chat ?? [],
        budgetUsd: spec.budget?.usd ?? 0,
      }
    : null;

  return (
    <CreationWorkspace
      gameId={id}
      title={game.title}
      status={game.status}
      cityName={city?.name ?? null}
      spec={workspaceSpec}
    />
  );
}
