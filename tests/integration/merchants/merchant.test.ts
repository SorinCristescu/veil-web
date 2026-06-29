import { describe, it, expect, beforeAll } from "vitest";
import { pool, db } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { venues } from "@/server/db/schema";
import {
  createDraftMerchant, getMerchantForOwner, updateMerchantIdentity, submitMerchant,
} from "@/server/merchants/merchant";
import { ConflictError, NotFoundError } from "@/server/authoring/errors";
import { ForbiddenError } from "@/server/auth/roles";
import { getOwnedMerchant } from "@/server/merchants/ownership";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

const owner = () => `user_m_${Math.random().toString(36).slice(2)}`;

describe("merchant accessors", () => {
  it("createDraftMerchant is idempotent and getMerchantForOwner reads it back", async () => {
    const o = owner();
    const a = await createDraftMerchant(o);
    const b = await createDraftMerchant(o);
    expect(a.id).toBe(b.id);
    expect((await getMerchantForOwner(o))?.id).toBe(a.id);
  });

  it("submit fails without identity and without a venue, succeeds once both exist", async () => {
    const o = owner();
    const m = await createDraftMerchant(o);
    await expect(submitMerchant(o)).rejects.toBeInstanceOf(ConflictError);

    await updateMerchantIdentity(o, { legalName: "Caffe", contactEmail: "x@y.ro" });
    await expect(submitMerchant(o)).rejects.toBeInstanceOf(ConflictError); // still no venue

    await db.insert(venues).values({ merchantId: m.id, name: "V1", lat: 44.43, lng: 26.1 });
    const submitted = await submitMerchant(o);
    expect(submitted.status).toBe("pending_review");
  });
});

describe("getOwnedMerchant", () => {
  it("throws NotFoundError for an absent merchant", async () => {
    await expect(
      getOwnedMerchant("00000000-0000-0000-0000-000000000000", owner()),
    ).rejects.toBeInstanceOf(NotFoundError);
  });

  it("throws ForbiddenError when the caller is not the owner", async () => {
    const o = owner();
    const m = await createDraftMerchant(o);
    await expect(
      getOwnedMerchant(m.id, "someone_else"),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("returns the merchant for the real owner", async () => {
    const o = owner();
    const m = await createDraftMerchant(o);
    const result = await getOwnedMerchant(m.id, o);
    expect(result.id).toBe(m.id);
    expect(result.ownerClerkId).toBe(o);
  });
});
