import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { merchants } from "@/server/db/schema";
import { ForbiddenError } from "@/server/auth/roles";
import { NotFoundError } from "@/server/authoring/errors";

export type Merchant = typeof merchants.$inferSelect;

/** Load a merchant and assert the caller owns it. */
export async function getOwnedMerchant(merchantId: string, clerkId: string): Promise<Merchant> {
  const [m] = await db.select().from(merchants).where(eq(merchants.id, merchantId));
  if (!m) throw new NotFoundError("merchant", merchantId);
  if (m.ownerClerkId !== clerkId) throw new ForbiddenError("merchant");
  return m;
}
