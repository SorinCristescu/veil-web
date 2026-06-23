import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { setPricing, getPricing } from "@/server/authoring/pricing";
import { PLATFORM_COMMISSION_BPS } from "@/server/billing/commission";
import { ForbiddenError } from "@/server/auth/roles";

const CREATOR = "user_creator_price";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [c] = await db.insert(cities).values({ name: `Oradea ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = c.id;
});

describe("setPricing / getPricing", () => {
  it("sets, snapshots commission, and updates on repeat (upsert)", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Priced" });
    expect(await getPricing(gameId, CREATOR)).toBeNull();
    await setPricing(gameId, CREATOR, { priceCents: 1500 });
    let p = await getPricing(gameId, CREATOR);
    expect(p).toEqual({ priceCents: 1500, currency: "EUR", platformCommissionBps: PLATFORM_COMMISSION_BPS });
    await setPricing(gameId, CREATOR, { priceCents: 2000, currency: "EUR" });
    p = await getPricing(gameId, CREATOR);
    expect(p?.priceCents).toBe(2000);
  });

  it("refuses a non-owner", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Priced2" });
    await expect(setPricing(gameId, "user_x", { priceCents: 100 })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
