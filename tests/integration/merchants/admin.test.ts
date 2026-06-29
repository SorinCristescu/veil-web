import { describe, it, expect, beforeAll } from "vitest";
import { pool, db } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { merchants, venues } from "@/server/db/schema";
import { createDraftMerchant, updateMerchantIdentity, submitMerchant } from "@/server/merchants/merchant";
import { addVenue } from "@/server/merchants/venues";
import { approveMerchant, rejectMerchant, listPendingMerchants } from "@/server/merchants/admin";
import { NotFoundError } from "@/server/authoring/errors";
import { eq } from "drizzle-orm";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

async function submittedMerchant() {
  const o = `user_a_${Math.random().toString(36).slice(2)}`;
  const m = await createDraftMerchant(o);
  await updateMerchantIdentity(o, { legalName: "Biz", contactEmail: "a@b.ro" });
  await addVenue(o, m.id, { name: "V", lat: 44.43, lng: 26.1 });
  await submitMerchant(o);
  return { o, id: m.id };
}

describe("admin review", () => {
  it("approve flips merchant→approved and its venues→live", async () => {
    const { id } = await submittedMerchant();
    expect((await listPendingMerchants()).some((r) => r.id === id)).toBe(true);
    await approveMerchant(id, "admin_1");
    const [m] = await db.select().from(merchants).where(eq(merchants.id, id));
    expect(m.status).toBe("approved");
    const vs = await db.select().from(venues).where(eq(venues.merchantId, id));
    expect(vs.every((v) => v.status === "live")).toBe(true);
  });

  it("reject sets reason; resubmit returns to pending_review and clears it", async () => {
    const { o, id } = await submittedMerchant();
    await rejectMerchant(id, "admin_1", "Address unclear");
    const [m1] = await db.select().from(merchants).where(eq(merchants.id, id));
    expect(m1.status).toBe("rejected");
    expect(m1.rejectionReason).toBe("Address unclear");
    const m2 = await submitMerchant(o);
    expect(m2.status).toBe("pending_review");
    expect(m2.rejectionReason).toBeNull();
  });

  it("approve/reject throw on a non-pending merchant", async () => {
    const { id } = await submittedMerchant();
    await approveMerchant(id, "admin_1"); // now 'approved', no longer pending
    await expect(approveMerchant(id, "admin_1")).rejects.toBeInstanceOf(NotFoundError);
    await expect(rejectMerchant(id, "admin_1", "too late")).rejects.toBeInstanceOf(NotFoundError);
  });
});
