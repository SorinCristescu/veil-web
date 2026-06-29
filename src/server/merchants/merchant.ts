import { and, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { merchants, venues } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { ConflictError, NotFoundError } from "@/server/authoring/errors";
import type { Merchant } from "./ownership";

export type { Merchant };

export async function getMerchantForOwner(clerkId: string): Promise<Merchant | null> {
  const [m] = await db.select().from(merchants).where(eq(merchants.ownerClerkId, clerkId));
  return m ?? null;
}

/** Create the draft merchant for this owner, or return the existing one. */
export async function createDraftMerchant(clerkId: string): Promise<Merchant> {
  const existing = await getMerchantForOwner(clerkId);
  if (existing) return existing;
  const [m] = await db.insert(merchants).values({ ownerClerkId: clerkId }).onConflictDoNothing().returning();
  if (m) {
    await recordAudit({ actorClerkId: clerkId, action: "merchant.created", entityType: "merchant", entityId: m.id });
    return m;
  }
  // Lost a race — the row now exists; read it back.
  const raced = await getMerchantForOwner(clerkId);
  if (raced) return raced;
  throw new ConflictError("Could not create merchant record.");
}

export interface IdentityPatch {
  legalName?: string;
  vatId?: string;
  contactEmail?: string;
  contactPhone?: string;
}

export async function updateMerchantIdentity(clerkId: string, patch: IdentityPatch): Promise<Merchant> {
  const m = await createDraftMerchant(clerkId);
  const [updated] = await db
    .update(merchants)
    .set({
      legalName: patch.legalName?.trim() ?? m.legalName,
      vatId: patch.vatId?.trim() ?? m.vatId,
      contactEmail: patch.contactEmail?.trim() ?? m.contactEmail,
      contactPhone: patch.contactPhone?.trim() ?? m.contactPhone,
      updatedAt: new Date(),
    })
    .where(and(eq(merchants.id, m.id), eq(merchants.ownerClerkId, clerkId)))
    .returning();
  return updated;
}

/** Gate: identity (legalName + contactEmail) complete AND ≥1 venue → pending_review. */
export async function submitMerchant(clerkId: string): Promise<Merchant> {
  const m = await getMerchantForOwner(clerkId);
  if (!m) throw new NotFoundError("merchant", clerkId);
  if (!m.legalName?.trim() || !m.contactEmail?.trim()) {
    throw new ConflictError("Add your business name and a contact email before submitting.");
  }
  const venueRows = await db.select({ id: venues.id }).from(venues).where(eq(venues.merchantId, m.id));
  if (venueRows.length === 0) throw new ConflictError("Add at least one venue before submitting.");

  const [updated] = await db
    .update(merchants)
    .set({ status: "pending_review", rejectionReason: null, updatedAt: new Date() })
    .where(and(eq(merchants.id, m.id), eq(merchants.ownerClerkId, clerkId)))
    .returning();
  if (!updated) throw new NotFoundError("merchant", clerkId);
  await recordAudit({ actorClerkId: clerkId, action: "merchant.submitted", entityType: "merchant", entityId: m.id });
  return updated;
}
