import "server-only";
import { inArray } from "drizzle-orm";
import { db } from "@/server/db/client";
import { placeKnowledge } from "@/server/db/schema";
import type { PlaceDossier } from "@/server/ai/spec";

/** The reusable slice of a researched place — cited facts, features, imagery. */
export type KnownDossier = Pick<PlaceDossier, "facts" | "features" | "imagery">;

/** Stable cross-game key for a real place: prefer the OSM id, else the Wikidata id. */
export function keyForRefs(refs?: { osmId?: string; wikidataId?: string }): string | null {
  if (refs?.osmId) return `osm:${refs.osmId}`;
  if (refs?.wikidataId) return `wd:${refs.wikidataId}`;
  return null;
}

const DEFAULT_FRESH_DAYS = 180;

/** Batch-fetch cached dossiers by key (only those researched within `freshDays`). */
export async function getKnowledge(
  keys: string[],
  opts: { freshDays?: number } = {},
): Promise<Map<string, KnownDossier>> {
  const out = new Map<string, KnownDossier>();
  const uniq = [...new Set(keys.filter(Boolean))];
  if (uniq.length === 0) return out;
  const rows = await db
    .select({ key: placeKnowledge.key, dossier: placeKnowledge.dossier, researchedAt: placeKnowledge.researchedAt })
    .from(placeKnowledge)
    .where(inArray(placeKnowledge.key, uniq));
  const cutoff = Date.now() - (opts.freshDays ?? DEFAULT_FRESH_DAYS) * 86_400_000;
  for (const r of rows) {
    if (r.researchedAt && r.researchedAt.getTime() < cutoff) continue; // stale — re-research
    out.set(r.key, r.dossier as KnownDossier);
  }
  return out;
}

/** Upsert a researched dossier into the shared KB (keyed by the stable place key). */
export async function putKnowledge(entry: {
  key: string;
  osmId?: string;
  wikidataId?: string;
  name: string;
  lat?: number;
  lng?: number;
  dossier: KnownDossier;
  source?: string;
}): Promise<void> {
  const dossier = entry.dossier as unknown as Record<string, unknown>;
  await db
    .insert(placeKnowledge)
    .values({
      key: entry.key,
      osmId: entry.osmId ?? null,
      wikidataId: entry.wikidataId ?? null,
      name: entry.name,
      lat: entry.lat ?? null,
      lng: entry.lng ?? null,
      dossier,
      source: entry.source ?? null,
      researchedAt: new Date(),
    })
    .onConflictDoUpdate({
      target: placeKnowledge.key,
      set: { dossier, name: entry.name, source: entry.source ?? null, researchedAt: new Date() },
    });
}
