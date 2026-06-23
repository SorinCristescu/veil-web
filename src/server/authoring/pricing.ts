import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { gamePricing } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { assertOwnsGame } from "./ownership";
import { PLATFORM_COMMISSION_BPS } from "@/server/billing/commission";

export async function setPricing(
  gameId: string,
  creatorClerkId: string,
  input: { priceCents: number; currency?: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertOwnsGame(gameId, creatorClerkId, tx);
    await tx
      .insert(gamePricing)
      .values({
        gameId,
        priceCents: input.priceCents,
        currency: input.currency ?? "EUR",
        platformCommissionBps: PLATFORM_COMMISSION_BPS,
      })
      .onConflictDoUpdate({
        target: gamePricing.gameId,
        set: {
          priceCents: input.priceCents,
          currency: input.currency ?? "EUR",
          platformCommissionBps: PLATFORM_COMMISSION_BPS,
          updatedAt: new Date(),
        },
      });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "game.pricing_set", entityType: "game", entityId: gameId },
      tx,
    );
  });
}

export async function getPricing(
  gameId: string,
  creatorClerkId: string,
): Promise<{ priceCents: number; currency: string; platformCommissionBps: number } | null> {
  await assertOwnsGame(gameId, creatorClerkId);
  const [row] = await db
    .select({
      priceCents: gamePricing.priceCents,
      currency: gamePricing.currency,
      platformCommissionBps: gamePricing.platformCommissionBps,
    })
    .from(gamePricing)
    .where(eq(gamePricing.gameId, gameId));
  return row ?? null;
}
