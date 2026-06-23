import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import {
  createBundle,
  addGameToBundle,
  removeGameFromBundle,
  listBundlesForCreator,
  getBundle,
} from "@/server/authoring/bundles";
import { ConflictError } from "@/server/authoring/errors";
import { ForbiddenError } from "@/server/auth/roles";

const CREATOR = "user_creator_bundle";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [c] = await db.insert(cities).values({ name: `Arad ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = c.id;
});

describe("bundles", () => {
  it("creates a bundle, adds/removes owned games, rejects duplicates and foreign games", async () => {
    const { bundleId } = await createBundle(CREATOR, { title: "City Pack", priceCents: 5000 });
    const g1 = await createGame({ creatorClerkId: CREATOR, cityId, title: "G1" });
    const g2 = await createGame({ creatorClerkId: CREATOR, cityId, title: "G2" });
    const foreign = await createGame({ creatorClerkId: "user_other", cityId, title: "Foreign" });

    await addGameToBundle(bundleId, g1.gameId, CREATOR);
    await addGameToBundle(bundleId, g2.gameId, CREATOR);
    await expect(addGameToBundle(bundleId, g1.gameId, CREATOR)).rejects.toBeInstanceOf(ConflictError);
    await expect(addGameToBundle(bundleId, foreign.gameId, CREATOR)).rejects.toBeInstanceOf(ForbiddenError);

    let detail = await getBundle(bundleId, CREATOR);
    expect(detail.gameIds.sort()).toEqual([g1.gameId, g2.gameId].sort());

    await removeGameFromBundle(bundleId, g1.gameId, CREATOR);
    detail = await getBundle(bundleId, CREATOR);
    expect(detail.gameIds).toEqual([g2.gameId]);

    const list = await listBundlesForCreator(CREATOR);
    expect(list.some((b) => b.id === bundleId)).toBe(true);
  });

  it("refuses bundle operations from a non-owner", async () => {
    const { bundleId } = await createBundle(CREATOR, { title: "Mine", priceCents: 100 });
    await expect(getBundle(bundleId, "user_x")).rejects.toBeInstanceOf(ForbiddenError);
  });
});
