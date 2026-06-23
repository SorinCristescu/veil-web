import { eq, asc, inArray } from "drizzle-orm";
import { db } from "@/server/db/client";
import { games, gameVersions, steps, stepHints } from "@/server/db/schema";
import { assertOwnsGame } from "./ownership";
import { NotFoundError } from "./errors";

export interface GameDetail {
  id: string;
  title: string;
  status: string;
  cityId: string;
  languageTags: string[];
  version: { id: string; versionNumber: number; state: string };
  steps: Array<{
    id: string;
    orderIndex: number;
    narrative: string | null;
    geofence: { lat: number; lng: number; radiusM: number } | null;
    answerSpec: unknown;
    hints: Array<{ id: string; orderIndex: number; text: string; timePenaltySeconds: number }>;
  }>;
}

export async function getGameForCreator(gameId: string, creatorClerkId: string): Promise<GameDetail> {
  await assertOwnsGame(gameId, creatorClerkId);
  const [g] = await db.select().from(games).where(eq(games.id, gameId));
  if (!g || !g.currentVersionId) throw new NotFoundError("game_version", gameId);
  const [v] = await db
    .select({ id: gameVersions.id, versionNumber: gameVersions.versionNumber, state: gameVersions.state })
    .from(gameVersions)
    .where(eq(gameVersions.id, g.currentVersionId));
  if (!v) throw new NotFoundError("game_version", g.currentVersionId);

  const stepRows = await db.select().from(steps).where(eq(steps.versionId, v.id)).orderBy(asc(steps.orderIndex));
  const stepIds = stepRows.map((s) => s.id);
  const hintRows = stepIds.length
    ? await db.select().from(stepHints).where(inArray(stepHints.stepId, stepIds)).orderBy(asc(stepHints.orderIndex))
    : [];
  const hintsByStep = new Map<string, GameDetail["steps"][number]["hints"]>();
  for (const h of hintRows) {
    if (!stepIds.includes(h.stepId)) continue;
    const list = hintsByStep.get(h.stepId) ?? [];
    list.push({ id: h.id, orderIndex: h.orderIndex, text: h.text, timePenaltySeconds: h.timePenaltySeconds });
    hintsByStep.set(h.stepId, list);
  }

  return {
    id: g.id,
    title: g.title,
    status: g.status,
    cityId: g.cityId,
    languageTags: g.languageTags,
    version: v,
    steps: stepRows.map((s) => ({
      id: s.id,
      orderIndex: s.orderIndex,
      narrative: s.narrative,
      geofence:
        s.geofenceLat !== null && s.geofenceLng !== null && s.geofenceRadiusM !== null
          ? { lat: s.geofenceLat, lng: s.geofenceLng, radiusM: s.geofenceRadiusM }
          : null,
      answerSpec: s.answerSpec,
      hints: hintsByStep.get(s.id) ?? [],
    })),
  };
}
