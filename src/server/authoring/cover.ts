import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { games, mediaAssets } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { assertOwnsGame } from "./ownership";
import { NotFoundError } from "./errors";
import { ForbiddenError } from "@/server/auth/roles";

/** Set a game's cover to an image asset. Both the game and the asset must be owned by the caller. */
export async function setGameCover(gameId: string, assetId: string, creatorClerkId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await assertOwnsGame(gameId, creatorClerkId, tx);

    const [asset] = await tx
      .select({ id: mediaAssets.id, ownerClerkId: mediaAssets.ownerClerkId, kind: mediaAssets.kind })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, assetId));
    if (!asset) throw new NotFoundError("media_asset", assetId);
    if (asset.ownerClerkId !== creatorClerkId) throw new ForbiddenError("creator");

    await tx.update(games).set({ coverMediaAssetId: assetId, updatedAt: new Date() }).where(eq(games.id, gameId));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "game.cover_set", entityType: "game", entityId: gameId },
      tx,
    );
  });
}
