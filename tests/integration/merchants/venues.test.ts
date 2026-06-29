import { describe, it, expect, beforeAll } from "vitest";
import { pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { createDraftMerchant } from "@/server/merchants/merchant";
import { addVenue, listVenues, updateVenue, removeVenue } from "@/server/merchants/venues";
import { ForbiddenError } from "@/server/auth/roles";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

const owner = () => `user_v_${Math.random().toString(36).slice(2)}`;

describe("venue accessors", () => {
  it("adds, clamps radius, lists, updates, and removes a venue", async () => {
    const o = owner();
    const m = await createDraftMerchant(o);
    const v = await addVenue(o, m.id, { name: "V", lat: 44.43, lng: 26.1, radiusM: 5000 });
    expect(v.radiusM).toBe(500); // clamped to max
    expect((await listVenues(m.id)).length).toBe(1);

    const u = await updateVenue(o, v.id, { name: "V2", radiusM: 10 });
    expect(u.name).toBe("V2");
    expect(u.radiusM).toBe(30); // clamped to min

    await removeVenue(o, v.id);
    expect((await listVenues(m.id)).length).toBe(0);
  });

  it("rejects a non-owner", async () => {
    const o = owner();
    const m = await createDraftMerchant(o);
    const v = await addVenue(o, m.id, { name: "X", lat: 1, lng: 1 });
    await expect(addVenue("intruder", m.id, { name: "X", lat: 1, lng: 1 })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(updateVenue("intruder", v.id, { name: "Z" })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(removeVenue("intruder", v.id)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
