import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, games } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { createMediaUpload } from "@/server/media/media";

const CREATOR = "user_creator_cover_col";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

describe("games.cover_media_asset_id", () => {
  it("can be set to a media asset id and read back", async () => {
    const [city] = await db.insert(cities).values({ name: `Brasov ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId: city.id, title: "Cover Column" });
    const media = await createMediaUpload({ ownerClerkId: CREATOR, kind: "image", contentType: "image/jpeg", altText: "cover" });

    await db.update(games).set({ coverMediaAssetId: media.assetId }).where(eq(games.id, gameId));

    const [row] = await db.select({ cover: games.coverMediaAssetId }).from(games).where(eq(games.id, gameId));
    expect(row.cover).toBe(media.assetId);
  });
});
