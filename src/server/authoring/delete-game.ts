import "server-only";
import { eq, inArray } from "drizzle-orm";
import { db } from "@/server/db/client";
import { games, gameVersions, steps, stepHints, stepMedia, gamePricing, bundleItems } from "@/server/db/schema";
import { assertOwnsGame } from "./ownership";

/**
 * Permanently delete a creator-owned game and ALL of its descendants, at any
 * creation stage. `places`, `agent_runs`, and `checkpoints` cascade on the game
 * delete; the remaining children (versions → steps → hints/media, pricing,
 * bundle links) have no cascade and are removed explicitly, deepest-first, in
 * one transaction so a partial failure rolls back.
 */
export async function deleteGameForCreator(gameId: string, creatorClerkId: string): Promise<void> {
  await assertOwnsGame(gameId, creatorClerkId);
  await db.transaction(async (tx) => {
    const versions = await tx.select({ id: gameVersions.id }).from(gameVersions).where(eq(gameVersions.gameId, gameId));
    const versionIds = versions.map((v) => v.id);
    if (versionIds.length) {
      const stepRows = await tx.select({ id: steps.id }).from(steps).where(inArray(steps.versionId, versionIds));
      const stepIds = stepRows.map((s) => s.id);
      if (stepIds.length) {
        await tx.delete(stepHints).where(inArray(stepHints.stepId, stepIds));
        await tx.delete(stepMedia).where(inArray(stepMedia.stepId, stepIds));
        await tx.delete(steps).where(inArray(steps.id, stepIds));
      }
      await tx.delete(gameVersions).where(eq(gameVersions.gameId, gameId));
    }
    await tx.delete(gamePricing).where(eq(gamePricing.gameId, gameId));
    await tx.delete(bundleItems).where(eq(bundleItems.gameId, gameId));
    // places / agent_runs / checkpoints have ON DELETE CASCADE.
    await tx.delete(games).where(eq(games.id, gameId));
  });
}
