import { eq, and } from "drizzle-orm";
import { db } from "@/server/db/client";
import { bundles, bundleItems } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { assertOwnsGame, type DbOrTx } from "./ownership";
import { NotFoundError, ConflictError } from "./errors";
import { ForbiddenError } from "@/server/auth/roles";

async function assertOwnsBundle(
  bundleId: string,
  creatorClerkId: string,
  tx: DbOrTx = db,
): Promise<void> {
  const [b] = await tx
    .select({ id: bundles.id, creatorClerkId: bundles.creatorClerkId })
    .from(bundles)
    .where(eq(bundles.id, bundleId));
  if (!b) throw new NotFoundError("bundle", bundleId);
  if (b.creatorClerkId !== creatorClerkId) throw new ForbiddenError("creator");
}

export async function createBundle(
  creatorClerkId: string,
  input: { title: string; priceCents: number; currency?: string },
): Promise<{ bundleId: string }> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(bundles)
      .values({
        creatorClerkId,
        title: input.title,
        priceCents: input.priceCents,
        currency: input.currency ?? "EUR",
      })
      .returning({ id: bundles.id });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "bundle.created", entityType: "bundle", entityId: row.id },
      tx,
    );
    return { bundleId: row.id };
  });
}

export async function addGameToBundle(
  bundleId: string,
  gameId: string,
  creatorClerkId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertOwnsBundle(bundleId, creatorClerkId, tx);
    await assertOwnsGame(gameId, creatorClerkId, tx);
    const [existing] = await tx
      .select({ id: bundleItems.id })
      .from(bundleItems)
      .where(and(eq(bundleItems.bundleId, bundleId), eq(bundleItems.gameId, gameId)));
    if (existing) throw new ConflictError("game already in bundle");
    const [row] = await tx
      .insert(bundleItems)
      .values({ bundleId, gameId })
      .returning({ id: bundleItems.id });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "bundle.game_added", entityType: "bundle_item", entityId: row.id },
      tx,
    );
  });
}

export async function removeGameFromBundle(
  bundleId: string,
  gameId: string,
  creatorClerkId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertOwnsBundle(bundleId, creatorClerkId, tx);
    await tx
      .delete(bundleItems)
      .where(and(eq(bundleItems.bundleId, bundleId), eq(bundleItems.gameId, gameId)));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "bundle.game_removed", entityType: "bundle", entityId: bundleId },
      tx,
    );
  });
}

export async function listBundlesForCreator(
  creatorClerkId: string,
): Promise<Array<{ id: string; title: string; priceCents: number; currency: string }>> {
  return db
    .select({ id: bundles.id, title: bundles.title, priceCents: bundles.priceCents, currency: bundles.currency })
    .from(bundles)
    .where(eq(bundles.creatorClerkId, creatorClerkId));
}

export async function getBundle(
  bundleId: string,
  creatorClerkId: string,
): Promise<{ id: string; title: string; priceCents: number; currency: string; gameIds: string[] }> {
  await assertOwnsBundle(bundleId, creatorClerkId);
  const [b] = await db
    .select({ id: bundles.id, title: bundles.title, priceCents: bundles.priceCents, currency: bundles.currency })
    .from(bundles)
    .where(eq(bundles.id, bundleId));
  if (!b) throw new NotFoundError("bundle", bundleId);
  const items = await db.select({ gameId: bundleItems.gameId }).from(bundleItems).where(eq(bundleItems.bundleId, bundleId));
  return { ...b, gameIds: items.map((i) => i.gameId) };
}
