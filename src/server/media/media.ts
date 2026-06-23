import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { mediaAssets } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { createPresignedPutUrl } from "./r2";
import { NotFoundError } from "@/server/authoring/errors";
import { ForbiddenError } from "@/server/auth/roles";

export interface CreateMediaUploadInput {
  ownerClerkId: string;
  kind: "image" | "audio";
  contentType: string;
  altText?: string;
  captions?: string;
}

export async function createMediaUpload(
  input: CreateMediaUploadInput,
): Promise<{ assetId: string; key: string; uploadUrl: string }> {
  if (input.kind === "image" && !input.altText?.trim()) {
    throw new Error("Image media requires alt text (accessibility)");
  }
  const key = `media/${input.ownerClerkId}/${randomUUID()}`;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(mediaAssets)
      .values({
        ownerClerkId: input.ownerClerkId,
        r2Key: key,
        kind: input.kind,
        contentType: input.contentType,
        altText: input.altText,
        captions: input.captions,
        status: "pending",
      })
      .returning({ id: mediaAssets.id });
    const uploadUrl = await createPresignedPutUrl(key, input.contentType);
    await recordAudit(
      { actorClerkId: input.ownerClerkId, action: "media.upload_created", entityType: "media_asset", entityId: row.id },
      tx,
    );
    return { assetId: row.id, key, uploadUrl };
  });
}

export async function confirmMediaUpload(
  assetId: string,
  ownerClerkId: string,
  input?: { sizeBytes?: number },
): Promise<void> {
  await db.transaction(async (tx) => {
    const [asset] = await tx
      .select({ id: mediaAssets.id, ownerClerkId: mediaAssets.ownerClerkId })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, assetId));
    if (!asset) throw new NotFoundError("media_asset", assetId);
    if (asset.ownerClerkId !== ownerClerkId) throw new ForbiddenError("creator");
    await tx
      .update(mediaAssets)
      .set({ status: "ready", sizeBytes: input?.sizeBytes })
      .where(eq(mediaAssets.id, assetId));
    await recordAudit(
      { actorClerkId: ownerClerkId, action: "media.confirmed", entityType: "media_asset", entityId: assetId },
      tx,
    );
  });
}
