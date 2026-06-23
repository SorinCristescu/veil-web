import { eq, and, gt, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { stepHints } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { type DbOrTx } from "./ownership";
import { assertEditableStep } from "./steps";
import { NotFoundError } from "./errors";

export async function addHint(
  stepId: string,
  creatorClerkId: string,
  input: { text: string; timePenaltySeconds?: number },
): Promise<{ hintId: string; orderIndex: number }> {
  return db.transaction(async (tx) => {
    await assertEditableStep(stepId, creatorClerkId, tx);
    const [{ next }] = await tx
      .select({ next: sql<number>`COALESCE(MAX(${stepHints.orderIndex}) + 1, 0)` })
      .from(stepHints)
      .where(eq(stepHints.stepId, stepId));
    const orderIndex = Number(next);
    const [row] = await tx
      .insert(stepHints)
      .values({ stepId, orderIndex, text: input.text, timePenaltySeconds: input.timePenaltySeconds ?? 0 })
      .returning({ id: stepHints.id });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "hint.added", entityType: "step_hint", entityId: row.id },
      tx,
    );
    return { hintId: row.id, orderIndex };
  });
}

async function loadHintStep(hintId: string, creatorClerkId: string, tx: DbOrTx) {
  const [h] = await tx
    .select({ id: stepHints.id, stepId: stepHints.stepId, orderIndex: stepHints.orderIndex })
    .from(stepHints)
    .where(eq(stepHints.id, hintId));
  if (!h) throw new NotFoundError("step_hint", hintId);
  await assertEditableStep(h.stepId, creatorClerkId, tx);
  return h;
}

export async function updateHint(
  hintId: string,
  creatorClerkId: string,
  patch: { text?: string; timePenaltySeconds?: number },
): Promise<void> {
  await db.transaction(async (tx) => {
    await loadHintStep(hintId, creatorClerkId, tx);
    await tx
      .update(stepHints)
      .set({ text: patch.text, timePenaltySeconds: patch.timePenaltySeconds })
      .where(eq(stepHints.id, hintId));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "hint.updated", entityType: "step_hint", entityId: hintId },
      tx,
    );
  });
}

export async function removeHint(hintId: string, creatorClerkId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const h = await loadHintStep(hintId, creatorClerkId, tx);
    await tx.delete(stepHints).where(eq(stepHints.id, hintId));
    await tx
      .update(stepHints)
      .set({ orderIndex: sql`${stepHints.orderIndex} - 1` })
      .where(and(eq(stepHints.stepId, h.stepId), gt(stepHints.orderIndex, h.orderIndex)));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "hint.removed", entityType: "step_hint", entityId: hintId },
      tx,
    );
  });
}
