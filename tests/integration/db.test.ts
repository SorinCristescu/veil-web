import { describe, it, expect, beforeAll } from "vitest";
import { pool } from "@/server/db/client";

describe("database", () => {
  beforeAll(async () => {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  });

  it("connects and runs a PostGIS function", async () => {
    const result = await pool.query<{ d: number }>(
      "SELECT ST_Distance(ST_MakePoint(0,0)::geography, ST_MakePoint(0,1)::geography) AS d;"
    );
    // ~111 km between 0,0 and 0,1 degrees of latitude.
    expect(Number(result.rows[0].d)).toBeGreaterThan(110_000);
  });
});
