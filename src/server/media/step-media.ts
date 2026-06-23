import { eq, and, gt, asc, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { stepMedia, mediaAssets } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { assertEditableStep } from "@/server/authoring/steps";
import { NotFoundError, ConflictError } from "@/server/authoring/errors";
import { ForbiddenError } from "@/server/auth/roles";

export async function attachMedia(
  stepId: string,
  mediaAssetId: string,
  creatorClerkId: string,
): Promise<{ id: string; orderIndex: number }> {
  return db.transaction(async (tx) => {
    await assertEditableStep(stepId, creatorClerkId, tx);
    const [asset] = await tx
      .select({ id: mediaAssets.id, ownerClerkId: mediaAssets.ownerClerkId })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, mediaAssetId));
    if (!asset) throw new NotFoundError("media_asset", mediaAssetId);
    if (asset.ownerClerkId !== creatorClerkId) throw new ForbiddenError("creator");

    const [existing] = await tx
      .select({ id: stepMedia.id })
      .from(stepMedia)
      .where(and(eq(stepMedia.stepId, stepId), eq(stepMedia.mediaAssetId, mediaAssetId)));
    if (existing) throw new ConflictError("media already attached to this step");

    const [{ next }] = await tx
      .select({ next: sql<number>`COALESCE(MAX(${stepMedia.orderIndex}) + 1, 0)` })
      .from(stepMedia)
      .where(eq(stepMedia.stepId, stepId));
    const orderIndex = Number(next);
    const [row] = await tx
      .insert(stepMedia)
      .values({ stepId, mediaAssetId, orderIndex })
      .returning({ id: stepMedia.id });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "step.media_attached", entityType: "step_media", entityId: row.id },
      tx,
    );
    return { id: row.id, orderIndex };
  });
}

export async function detachMedia(
  stepId: string,
  mediaAssetId: string,
  creatorClerkId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertEditableStep(stepId, creatorClerkId, tx);
    const [link] = await tx
      .select({ id: stepMedia.id, orderIndex: stepMedia.orderIndex })
      .from(stepMedia)
      .where(and(eq(stepMedia.stepId, stepId), eq(stepMedia.mediaAssetId, mediaAssetId)));
    if (!link) throw new NotFoundError("step_media", `${stepId}/${mediaAssetId}`);
    await tx.delete(stepMedia).where(eq(stepMedia.id, link.id));
    await tx
      .update(stepMedia)
      .set({ orderIndex: sql`${stepMedia.orderIndex} - 1` })
      .where(and(eq(stepMedia.stepId, stepId), gt(stepMedia.orderIndex, link.orderIndex)));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "step.media_detached", entityType: "step_media", entityId: link.id },
      tx,
    );
  });
}

export async function listStepMedia(
  stepId: string,
  creatorClerkId: string,
): Promise<Array<{ mediaAssetId: string; orderIndex: number; kind: string; r2Key: string; altText: string | null }>> {
  await assertEditableStep(stepId, creatorClerkId, db);
  return db
    .select({
      mediaAssetId: stepMedia.mediaAssetId,
      orderIndex: stepMedia.orderIndex,
      kind: mediaAssets.kind,
      r2Key: mediaAssets.r2Key,
      altText: mediaAssets.altText,
    })
    .from(stepMedia)
    .innerJoin(mediaAssets, eq(mediaAssets.id, stepMedia.mediaAssetId))
    .where(eq(stepMedia.stepId, stepId))
    .orderBy(asc(stepMedia.orderIndex));
}
