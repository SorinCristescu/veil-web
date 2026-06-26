import { and, eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { merchants, venues } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { NotFoundError } from "@/server/authoring/errors";
import type { Merchant } from "./ownership";
import type { Venue } from "./venues";

export async function listPendingMerchants() {
  return db
    .select({
      id: merchants.id,
      legalName: merchants.legalName,
      contactEmail: merchants.contactEmail,
      submittedAt: merchants.updatedAt,
      venueCount: sql<number>`(select count(*)::int from ${venues} where ${venues.merchantId} = ${merchants.id})`,
    })
    .from(merchants)
    .where(eq(merchants.status, "pending_review"));
}

export async function getMerchantForReview(merchantId: string): Promise<{ merchant: Merchant; venues: Venue[] }> {
  const [m] = await db.select().from(merchants).where(eq(merchants.id, merchantId));
  if (!m) throw new NotFoundError("merchant", merchantId);
  const vs = await db.select().from(venues).where(eq(venues.merchantId, merchantId));
  return { merchant: m, venues: vs };
}

export async function approveMerchant(merchantId: string, adminClerkId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [m] = await tx
      .update(merchants)
      .set({ status: "approved", rejectionReason: null, updatedAt: new Date() })
      .where(and(eq(merchants.id, merchantId), eq(merchants.status, "pending_review")))
      .returning({ id: merchants.id });
    if (!m) throw new NotFoundError("pending merchant", merchantId);
    await tx.update(venues).set({ status: "live" }).where(eq(venues.merchantId, merchantId));
    await recordAudit(
      { actorClerkId: adminClerkId, action: "merchant.approved", entityType: "merchant", entityId: merchantId },
      tx,
    );
  });
}

export async function rejectMerchant(merchantId: string, adminClerkId: string, reason: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [m] = await tx
      .update(merchants)
      .set({ status: "rejected", rejectionReason: reason.trim() || "Rejected", updatedAt: new Date() })
      .where(and(eq(merchants.id, merchantId), eq(merchants.status, "pending_review")))
      .returning({ id: merchants.id });
    if (!m) throw new NotFoundError("pending merchant", merchantId);
    await recordAudit(
      { actorClerkId: adminClerkId, action: "merchant.rejected", entityType: "merchant", entityId: merchantId, metadata: { reason } },
      tx,
    );
  });
}
