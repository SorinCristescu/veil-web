import "server-only";
import { and, eq, asc } from "drizzle-orm";
import { db } from "@/server/db/client";
import { places } from "@/server/db/schema";
import type { PlaceDossier } from "@/server/ai/spec";
import type { DbOrTx } from "./ownership";

/** Mirror the spec's candidate place dossiers into the normalized `places` table
 *  (idempotent: replaces existing candidate rows for the game). */
export async function mirrorCandidatePlaces(gameId: string, dossiers: PlaceDossier[], tx: DbOrTx = db): Promise<void> {
  await tx.delete(places).where(and(eq(places.gameId, gameId), eq(places.status, "candidate")));
  if (dossiers.length === 0) return;
  await tx.insert(places).values(
    dossiers.map((d, i) => ({
      gameId,
      name: d.name,
      lat: d.coords[0],
      lng: d.coords[1],
      refs: d.refs ?? null,
      category: d.category ?? null,
      storyPotential: d.storyPotential ?? null,
      ord: i,
      verification: d.verification ?? "unverified",
      dossier: d as unknown as Record<string, unknown>,
      status: "candidate" as const,
    })),
  );
}

/** Mark all of a game's candidate places approved (the places gate). */
export async function approveCandidatePlaces(gameId: string, tx: DbOrTx = db): Promise<void> {
  await tx.update(places).set({ status: "approved" }).where(and(eq(places.gameId, gameId), eq(places.status, "candidate")));
}

export async function listPlaceRows(gameId: string, tx: DbOrTx = db) {
  return tx
    .select({ id: places.id, name: places.name, lat: places.lat, lng: places.lng, storyPotential: places.storyPotential, status: places.status })
    .from(places)
    .where(eq(places.gameId, gameId))
    .orderBy(asc(places.ord));
}
