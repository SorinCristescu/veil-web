import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { addStep } from "@/server/authoring/steps";
import { createMediaUpload } from "@/server/media/media";
import { attachMedia, detachMedia, listStepMedia } from "@/server/media/step-media";
import { ConflictError } from "@/server/authoring/errors";
import { ForbiddenError } from "@/server/auth/roles";

const CREATOR = "user_creator_sm";
let cityId: string;
let stepId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [c] = await db.insert(cities).values({ name: `Timisoara ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = c.id;
  const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Media Game" });
  ({ stepId } = await addStep(gameId, CREATOR, { answerSpec: { type: "photo" } }));
});

describe("attachMedia / listStepMedia / detachMedia", () => {
  it("attaches owned media, lists in order, rejects duplicates, and re-compacts on detach", async () => {
    const m0 = await createMediaUpload({ ownerClerkId: CREATOR, kind: "image", contentType: "image/jpeg", altText: "x" });
    const m1 = await createMediaUpload({ ownerClerkId: CREATOR, kind: "audio", contentType: "audio/mpeg" });
    const a0 = await attachMedia(stepId, m0.assetId, CREATOR);
    const a1 = await attachMedia(stepId, m1.assetId, CREATOR);
    expect([a0.orderIndex, a1.orderIndex]).toEqual([0, 1]);
    await expect(attachMedia(stepId, m0.assetId, CREATOR)).rejects.toBeInstanceOf(ConflictError);

    const list = await listStepMedia(stepId, CREATOR);
    expect(list.map((x) => x.mediaAssetId)).toEqual([m0.assetId, m1.assetId]);

    await detachMedia(stepId, m0.assetId, CREATOR);
    const after = await listStepMedia(stepId, CREATOR);
    expect(after.map((x) => x.orderIndex)).toEqual([0]);
    expect(after[0].mediaAssetId).toBe(m1.assetId);
  });

  it("rejects attaching media the caller does not own", async () => {
    const foreign = await createMediaUpload({ ownerClerkId: "user_other", kind: "audio", contentType: "audio/mpeg" });
    await expect(attachMedia(stepId, foreign.assetId, CREATOR)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
