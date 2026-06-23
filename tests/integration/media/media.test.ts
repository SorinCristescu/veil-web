import { describe, it, expect, beforeAll } from "vitest";
import { pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { db } from "@/server/db/client";
import { mediaAssets } from "@/server/db/schema";
import { createMediaUpload, confirmMediaUpload } from "@/server/media/media";
import { ForbiddenError } from "@/server/auth/roles";
import { eq } from "drizzle-orm";

const OWNER = "user_media_owner";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

describe("createMediaUpload", () => {
  it("creates a pending asset with a presigned URL and a namespaced key", async () => {
    const r = await createMediaUpload({
      ownerClerkId: OWNER,
      kind: "image",
      contentType: "image/jpeg",
      altText: "A bronze statue",
    });
    expect(r.key.startsWith(`media/${OWNER}/`)).toBe(true);
    expect(r.uploadUrl).toContain("X-Amz-Signature=");
    const [row] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, r.assetId));
    expect(row.status).toBe("pending");
    expect(row.altText).toBe("A bronze statue");
  });

  it("requires alt text for images", async () => {
    await expect(
      createMediaUpload({ ownerClerkId: OWNER, kind: "image", contentType: "image/png" }),
    ).rejects.toThrow();
  });

  it("allows audio without alt text", async () => {
    const r = await createMediaUpload({ ownerClerkId: OWNER, kind: "audio", contentType: "audio/mpeg" });
    expect(r.assetId).toBeTruthy();
  });
});

describe("confirmMediaUpload", () => {
  it("marks an owned asset ready and rejects a non-owner", async () => {
    const r = await createMediaUpload({ ownerClerkId: OWNER, kind: "audio", contentType: "audio/mpeg" });
    await expect(confirmMediaUpload(r.assetId, "user_intruder")).rejects.toBeInstanceOf(ForbiddenError);
    await confirmMediaUpload(r.assetId, OWNER, { sizeBytes: 12345 });
    const [row] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, r.assetId));
    expect(row.status).toBe("ready");
    expect(row.sizeBytes).toBe(12345);
  });
});
