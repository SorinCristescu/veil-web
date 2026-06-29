import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, games } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { createMediaUpload } from "@/server/media/media";
import { setGameCover } from "@/server/authoring/cover";
import { ForbiddenError } from "@/server/auth/roles";
import { NotFoundError } from "@/server/authoring/errors";

const CREATOR = "user_creator_cover";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [c] = await db.insert(cities).values({ name: `Sibiu ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = c.id;
});

describe("setGameCover", () => {
  it("sets the cover FK for an owned game + owned asset", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Has Cover" });
    const media = await createMediaUpload({ ownerClerkId: CREATOR, kind: "image", contentType: "image/png", altText: "a" });
    await setGameCover(gameId, media.assetId, CREATOR);
    const [row] = await db.select({ cover: games.coverMediaAssetId }).from(games).where(eq(games.id, gameId));
    expect(row.cover).toBe(media.assetId);
  });

  it("rejects a non-owner of the game", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Guard Game" });
    const media = await createMediaUpload({ ownerClerkId: "user_intruder", kind: "image", contentType: "image/png", altText: "a" });
    await expect(setGameCover(gameId, media.assetId, "user_intruder")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects an asset owned by someone else", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Foreign Asset" });
    const foreign = await createMediaUpload({ ownerClerkId: "user_other", kind: "image", contentType: "image/png", altText: "a" });
    await expect(setGameCover(gameId, foreign.assetId, CREATOR)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws NotFoundError for an unknown asset", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "No Asset" });
    await expect(setGameCover(gameId, "00000000-0000-0000-0000-000000000000", CREATOR)).rejects.toBeInstanceOf(NotFoundError);
  });
});
