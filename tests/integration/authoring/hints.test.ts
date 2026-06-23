import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, steps, stepHints } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { addStep, reorderSteps } from "@/server/authoring/steps";
import { addHint, updateHint, removeHint } from "@/server/authoring/hints";
import { ConflictError } from "@/server/authoring/errors";
import { eq, asc } from "drizzle-orm";

const CREATOR = "user_creator_hints";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [city] = await db.insert(cities).values({ name: `Brasov ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = city.id;
});

describe("reorderSteps", () => {
  it("applies a new order and rejects a mismatched id set", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Reorder" });
    const a = await addStep(gameId, CREATOR, { answerSpec: { type: "photo" } });
    const b = await addStep(gameId, CREATOR, { answerSpec: { type: "photo" } });
    await reorderSteps(gameId, CREATOR, [b.stepId, a.stepId]);
    const ordered = await db.select({ id: steps.id, oi: steps.orderIndex }).from(steps)
      .where(eq(steps.versionId, (await db.select({ v: steps.versionId }).from(steps).where(eq(steps.id, a.stepId)))[0].v))
      .orderBy(asc(steps.orderIndex));
    expect(ordered.map((s) => s.id)).toEqual([b.stepId, a.stepId]);
    await expect(reorderSteps(gameId, CREATOR, [a.stepId])).rejects.toBeInstanceOf(ConflictError);
  });

  it("rejects duplicate ids in orderedStepIds", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Reorder Dup" });
    const a = await addStep(gameId, CREATOR, { answerSpec: { type: "photo" } });
    const b = await addStep(gameId, CREATOR, { answerSpec: { type: "photo" } });
    await expect(reorderSteps(gameId, CREATOR, [a.stepId, a.stepId])).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("hints", () => {
  it("adds, updates, and re-compacts hints with penalties", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Hints" });
    const step = await addStep(gameId, CREATOR, { answerSpec: { type: "text", answer: "x" } });
    const h0 = await addHint(step.stepId, CREATOR, { text: "look up", timePenaltySeconds: 30 });
    const h1 = await addHint(step.stepId, CREATOR, { text: "the tower" });
    expect(h0.orderIndex).toBe(0);
    expect(h1.orderIndex).toBe(1);
    await updateHint(h1.hintId, CREATOR, { timePenaltySeconds: 60 });
    await removeHint(h0.hintId, CREATOR);
    const rows = await db.select({ id: stepHints.id, oi: stepHints.orderIndex, p: stepHints.timePenaltySeconds })
      .from(stepHints).where(eq(stepHints.stepId, step.stepId)).orderBy(asc(stepHints.orderIndex));
    expect(rows.map((r) => r.oi)).toEqual([0]);
    expect(rows[0].id).toBe(h1.hintId);
    expect(rows[0].p).toBe(60);
  });
});
