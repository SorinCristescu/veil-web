import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { addStep } from "@/server/authoring/steps";
import { addHint } from "@/server/authoring/hints";
import { getGameForCreator } from "@/server/authoring/read";
import { ForbiddenError } from "@/server/auth/roles";

const CREATOR = "user_creator_read";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [city] = await db.insert(cities).values({ name: `Sibiu ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = city.id;
});

describe("getGameForCreator", () => {
  it("returns the game with ordered steps and hints", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Read Me" });
    const s0 = await addStep(gameId, CREATOR, {
      narrative: "start",
      geofence: { lat: 45.79, lng: 24.15, radiusM: 25 },
      answerSpec: { type: "text", answer: "council" },
    });
    await addStep(gameId, CREATOR, { answerSpec: { type: "photo" } });
    await addHint(s0.stepId, CREATOR, { text: "second hint" });
    await addHint(s0.stepId, CREATOR, { text: "first hint" }); // added after; order by orderIndex still 0,1

    const detail = await getGameForCreator(gameId, CREATOR);
    expect(detail.title).toBe("Read Me");
    expect(detail.version.versionNumber).toBe(1);
    expect(detail.steps).toHaveLength(2);
    expect(detail.steps[0].id).toBe(s0.stepId);
    expect(detail.steps[0].geofence).toEqual({ lat: 45.79, lng: 24.15, radiusM: 25 });
    expect(detail.steps[1].geofence).toBeNull();
    expect(detail.steps[0].hints.map((h) => h.orderIndex)).toEqual([0, 1]);
    expect(detail.steps[1].hints).toHaveLength(0);
  });

  it("refuses a non-owner", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Secret" });
    await expect(getGameForCreator(gameId, "user_nope")).rejects.toBeInstanceOf(ForbiddenError);
  });
});
