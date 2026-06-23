import { eq, sql, and, gt } from "drizzle-orm";
import { db } from "@/server/db/client";
import { steps, gameVersions } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { loadEditableDraft, type DbOrTx } from "./ownership";
import { NotFoundError } from "./errors";
import { parseAnswerSpec } from "./answer-spec";

interface Geofence {
  lat: number;
  lng: number;
  radiusM: number;
}

export interface AddStepInput {
  narrative?: string;
  geofence?: Geofence;
  answerSpec: unknown;
}

export async function addStep(
  gameId: string,
  creatorClerkId: string,
  input: AddStepInput,
): Promise<{ stepId: string; orderIndex: number }> {
  parseAnswerSpec(input.answerSpec); // throws on invalid — content is data, validated before persist
  return db.transaction(async (tx) => {
    const { versionId } = await loadEditableDraft(gameId, creatorClerkId, tx);
    const [{ next }] = await tx
      .select({ next: sql<number>`COALESCE(MAX(${steps.orderIndex}) + 1, 0)` })
      .from(steps)
      .where(eq(steps.versionId, versionId));
    const orderIndex = Number(next);
    const [row] = await tx
      .insert(steps)
      .values({
        versionId,
        orderIndex,
        narrative: input.narrative,
        geofenceLat: input.geofence?.lat,
        geofenceLng: input.geofence?.lng,
        geofenceRadiusM: input.geofence?.radiusM,
        answerSpec: input.answerSpec,
      })
      .returning({ id: steps.id });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "step.added", entityType: "step", entityId: row.id },
      tx,
    );
    return { stepId: row.id, orderIndex };
  });
}

/** Loads the step's game + version, asserting ownership and draft-state. */
async function assertEditableStep(stepId: string, creatorClerkId: string, tx: DbOrTx) {
  const [s] = await tx
    .select({ id: steps.id, versionId: steps.versionId, gameId: gameVersions.gameId })
    .from(steps)
    .innerJoin(gameVersions, eq(gameVersions.id, steps.versionId))
    .where(eq(steps.id, stepId));
  if (!s) throw new NotFoundError("step", stepId);
  await loadEditableDraft(s.gameId, creatorClerkId, tx); // ownership + draft guard
  return s;
}

export interface UpdateStepPatch {
  narrative?: string;
  geofence?: Geofence;
  answerSpec?: unknown;
}

export async function updateStep(
  stepId: string,
  creatorClerkId: string,
  patch: UpdateStepPatch,
): Promise<void> {
  if (patch.answerSpec !== undefined) parseAnswerSpec(patch.answerSpec);
  await db.transaction(async (tx) => {
    await assertEditableStep(stepId, creatorClerkId, tx);
    await tx
      .update(steps)
      .set({
        narrative: patch.narrative,
        geofenceLat: patch.geofence?.lat,
        geofenceLng: patch.geofence?.lng,
        geofenceRadiusM: patch.geofence?.radiusM,
        ...(patch.answerSpec !== undefined ? { answerSpec: patch.answerSpec } : {}),
        updatedAt: new Date(),
      })
      .where(eq(steps.id, stepId));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "step.updated", entityType: "step", entityId: stepId },
      tx,
    );
  });
}

export async function removeStep(stepId: string, creatorClerkId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const s = await assertEditableStep(stepId, creatorClerkId, tx);
    const [removed] = await tx
      .select({ orderIndex: steps.orderIndex })
      .from(steps)
      .where(eq(steps.id, stepId));
    await tx.delete(steps).where(eq(steps.id, stepId));
    // Re-compact: every later step shifts down by one to keep 0..n-1 contiguous.
    await tx
      .update(steps)
      .set({ orderIndex: sql`${steps.orderIndex} - 1` })
      .where(and(eq(steps.versionId, s.versionId), gt(steps.orderIndex, removed.orderIndex)));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "step.removed", entityType: "step", entityId: stepId },
      tx,
    );
  });
}
