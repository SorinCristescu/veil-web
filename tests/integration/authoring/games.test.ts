import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, games, gameVersions } from "@/server/db/schema";
import { createGame, updateGameMeta, listGamesForCreator } from "@/server/authoring/games";
import { assertOwnsGame } from "@/server/authoring/ownership";
import { ForbiddenError } from "@/server/auth/roles";
import { NotFoundError } from "@/server/authoring/errors";
import { eq } from "drizzle-orm";

const CREATOR = "user_creator_games";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [city] = await db
    .insert(cities)
    .values({ name: `Cluj ${Date.now()}`, country: "RO", enabled: true })
    .returning({ id: cities.id });
  cityId = city.id;
});

describe("createGame", () => {
  it("creates a game with an initial draft version and sets currentVersionId", async () => {
    const { gameId, versionId } = await createGame({
      creatorClerkId: CREATOR,
      cityId,
      title: "Ghosts of the Old Town",
    });
    const [g] = await db.select().from(games).where(eq(games.id, gameId));
    expect(g.status).toBe("draft");
    expect(g.currentVersionId).toBe(versionId);
    expect(g.languageTags).toEqual(["en"]);
    const [v] = await db.select().from(gameVersions).where(eq(gameVersions.id, versionId));
    expect(v.versionNumber).toBe(1);
    expect(v.state).toBe("draft");
  });
});

describe("assertOwnsGame", () => {
  it("throws ForbiddenError for a non-owner, NotFoundError for a missing game", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Mine" });
    await expect(assertOwnsGame(gameId, "user_someone_else")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      assertOwnsGame("00000000-0000-0000-0000-000000000000", CREATOR),
    ).rejects.toBeInstanceOf(NotFoundError);
    const owned = await assertOwnsGame(gameId, CREATOR);
    expect(owned.id).toBe(gameId);
  });
});

describe("updateGameMeta + listGamesForCreator", () => {
  it("updates owned fields and lists the creator's games", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Draft" });
    await updateGameMeta(gameId, CREATOR, { title: "Renamed", usesAr: true, languageTags: ["en", "ro"] });
    const [g] = await db.select().from(games).where(eq(games.id, gameId));
    expect(g.title).toBe("Renamed");
    expect(g.usesAr).toBe(true);
    expect(g.languageTags).toEqual(["en", "ro"]);
    const list = await listGamesForCreator(CREATOR);
    expect(list.some((x) => x.id === gameId)).toBe(true);
  });
});
