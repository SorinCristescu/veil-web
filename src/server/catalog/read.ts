import { eq, and, asc, count, inArray } from "drizzle-orm";
import { db } from "@/server/db/client";
import { games, steps, cities, gamePricing, mediaAssets } from "@/server/db/schema";
import type { GameCard, PublicGameDetail } from "@/lib/catalog";
import { publicMediaUrl } from "@/server/media/public-url";

/** Build cover fields from a joined media asset; only "ready" assets are exposed publicly. */
function coverFields(
  r2Key: string | null,
  altText: string | null,
  status: string | null,
): { coverImageUrl: string | null; coverAlt: string | null } {
  if (status !== "ready" || !r2Key) return { coverImageUrl: null, coverAlt: null };
  return { coverImageUrl: publicMediaUrl(r2Key), coverAlt: altText };
}

/** Map a 0/positive step count for each currentVersionId in one grouped query. */
async function stepCountsByVersion(versionIds: Array<string | null>): Promise<Map<string, number>> {
  const ids = versionIds.filter((v): v is string => v !== null);
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ versionId: steps.versionId, n: count() })
    .from(steps)
    .where(inArray(steps.versionId, ids))
    .groupBy(steps.versionId);
  return new Map(rows.map((r) => [r.versionId, Number(r.n)]));
}

export async function listPublishedGames(opts?: { cityId?: string }): Promise<GameCard[]> {
  const where = opts?.cityId
    ? and(eq(games.status, "published"), eq(games.cityId, opts.cityId))
    : eq(games.status, "published");

  const rows = await db
    .select({
      id: games.id,
      title: games.title,
      synopsis: games.synopsis,
      cityId: games.cityId,
      cityName: cities.name,
      difficulty: games.difficulty,
      durationMinutes: games.durationMinutes,
      usesAr: games.usesAr,
      currentVersionId: games.currentVersionId,
      priceCents: gamePricing.priceCents,
      currency: gamePricing.currency,
      coverKey: mediaAssets.r2Key,
      coverAlt: mediaAssets.altText,
      coverStatus: mediaAssets.status,
    })
    .from(games)
    .leftJoin(cities, eq(games.cityId, cities.id))
    .leftJoin(gamePricing, eq(gamePricing.gameId, games.id))
    .leftJoin(mediaAssets, eq(mediaAssets.id, games.coverMediaAssetId))
    .where(where)
    .orderBy(asc(games.createdAt));

  const counts = await stepCountsByVersion(rows.map((r) => r.currentVersionId));

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    synopsis: r.synopsis,
    cityId: r.cityId,
    cityName: r.cityName,
    difficulty: r.difficulty,
    durationMinutes: r.durationMinutes,
    usesAr: r.usesAr,
    price: r.priceCents !== null ? { cents: r.priceCents, currency: r.currency ?? "EUR" } : null,
    stepCount: r.currentVersionId ? counts.get(r.currentVersionId) ?? 0 : 0,
    ...coverFields(r.coverKey, r.coverAlt, r.coverStatus),
  }));
}

export async function getPublishedGame(id: string): Promise<PublicGameDetail | null> {
  const [r] = await db
    .select({
      id: games.id,
      title: games.title,
      synopsis: games.synopsis,
      theme: games.theme,
      cityId: games.cityId,
      cityName: cities.name,
      difficulty: games.difficulty,
      durationMinutes: games.durationMinutes,
      usesAr: games.usesAr,
      safetyNotes: games.safetyNotes,
      accessibilityNotes: games.accessibilityNotes,
      languageTags: games.languageTags,
      currentVersionId: games.currentVersionId,
      priceCents: gamePricing.priceCents,
      currency: gamePricing.currency,
      coverKey: mediaAssets.r2Key,
      coverAlt: mediaAssets.altText,
      coverStatus: mediaAssets.status,
    })
    .from(games)
    .leftJoin(cities, eq(games.cityId, cities.id))
    .leftJoin(gamePricing, eq(gamePricing.gameId, games.id))
    .leftJoin(mediaAssets, eq(mediaAssets.id, games.coverMediaAssetId))
    .where(and(eq(games.id, id), eq(games.status, "published")));

  if (!r) return null;

  const counts = await stepCountsByVersion([r.currentVersionId]);

  return {
    id: r.id,
    title: r.title,
    synopsis: r.synopsis,
    theme: r.theme,
    cityId: r.cityId,
    cityName: r.cityName,
    difficulty: r.difficulty,
    durationMinutes: r.durationMinutes,
    usesAr: r.usesAr,
    safetyNotes: r.safetyNotes,
    accessibilityNotes: r.accessibilityNotes,
    languageTags: r.languageTags,
    price: r.priceCents !== null ? { cents: r.priceCents, currency: r.currency ?? "EUR" } : null,
    stepCount: r.currentVersionId ? counts.get(r.currentVersionId) ?? 0 : 0,
    ...coverFields(r.coverKey, r.coverAlt, r.coverStatus),
  };
}

export async function listCitiesWithPublishedGames(): Promise<Array<{ id: string; name: string }>> {
  return db
    .selectDistinct({ id: cities.id, name: cities.name })
    .from(cities)
    .innerJoin(games, eq(games.cityId, cities.id))
    .where(eq(games.status, "published"))
    .orderBy(asc(cities.name));
}
