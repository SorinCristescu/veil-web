import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { merchants, venues } from "@/server/db/schema";
import { eq } from "drizzle-orm";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

describe("merchants/venues schema", () => {
  it("inserts a draft merchant and a venue with a generated geom", async () => {
    const owner = `user_schema_${Date.now()}`;
    const [m] = await db
      .insert(merchants)
      .values({ ownerClerkId: owner, legalName: "Cărturești", contactEmail: "a@b.ro" })
      .returning({ id: merchants.id, status: merchants.status });
    expect(m.status).toBe("draft");

    const [v] = await db
      .insert(venues)
      .values({ merchantId: m.id, name: "Carusel", lat: 44.4319, lng: 26.1015, radiusM: 120 })
      .returning({ id: venues.id, status: venues.status });
    expect(v.status).toBe("draft");

    const [row] = await db
      .select({ geom: venues.geom })
      .from(venues)
      .where(eq(venues.id, v.id));
    expect(row.geom).toBeTruthy(); // geom is generated from lng/lat
  });

  it("rejects a second merchant for the same owner (unique ownerClerkId)", async () => {
    const owner = `user_unique_${Date.now()}`;
    await db.insert(merchants).values({ ownerClerkId: owner });
    await expect(db.insert(merchants).values({ ownerClerkId: owner })).rejects.toThrow();
  });
});
