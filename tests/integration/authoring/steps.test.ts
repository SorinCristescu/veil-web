import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, steps } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { addStep, updateStep, removeStep } from "@/server/authoring/steps";
import { ForbiddenError } from "@/server/auth/roles";
import { eq, asc } from "drizzle-orm";

const CREATOR = "user_creator_steps";
let cityId: string;
let gameId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [city] = await db.insert(cities).values({ name: `Iasi ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = city.id;
  ({ gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Steps Game" }));
});

describe("addStep / geofence", () => {
  it("adds steps with incrementing orderIndex and stores a queryable geography point", async () => {
    const a = await addStep(gameId, CREATOR, {
      narrative: "Find the statue",
      geofence: { lat: 47.1585, lng: 27.6014, radiusM: 25 },
      answerSpec: { type: "text", answer: "Cuza" },
    });
    const b = await addStep(gameId, CREATOR, {
      geofence: { lat: 47.16, lng: 27.6, radiusM: 30 },
      answerSpec: { type: "location_only" },
    });
    expect(a.orderIndex).toBe(0);
    expect(b.orderIndex).toBe(1);
    // The generated geography column is populated and spatially queryable.
    const near = await pool.query<{ id: string }>(
      `SELECT id FROM steps WHERE ST_DWithin(geofence_center, ST_SetSRID(ST_MakePoint($1,$2),4326)::geography, 100) AND version_id = (SELECT current_version_id FROM games WHERE id = $3)`,
      [27.6014, 47.1585, gameId],
    );
    expect(near.rows.length).toBeGreaterThanOrEqual(1);
  });

  it("rejects an invalid answerSpec", async () => {
    await expect(addStep(gameId, CREATOR, { answerSpec: { type: "riddle" } })).rejects.toThrow();
  });

  it("refuses a non-owner", async () => {
    await expect(
      addStep(gameId, "user_intruder", { answerSpec: { type: "photo" } }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("updateStep / removeStep", () => {
  it("updates a step and re-compacts order on removal", async () => {
    const { gameId: gid } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Compact" });
    const s0 = await addStep(gid, CREATOR, { answerSpec: { type: "photo" } });
    const s1 = await addStep(gid, CREATOR, { answerSpec: { type: "photo" } });
    const s2 = await addStep(gid, CREATOR, { answerSpec: { type: "photo" } });
    await updateStep(s1.stepId, CREATOR, { narrative: "middle" });
    await removeStep(s0.stepId, CREATOR);
    const remaining = await db
      .select({ id: steps.id, orderIndex: steps.orderIndex })
      .from(steps)
      .where(eq(steps.versionId, (await db.select({ v: steps.versionId }).from(steps).where(eq(steps.id, s1.stepId)))[0].v))
      .orderBy(asc(steps.orderIndex));
    expect(remaining.map((r) => r.orderIndex)).toEqual([0, 1]);
    expect(remaining.map((r) => r.id)).toEqual([s1.stepId, s2.stepId]);
  });
});
