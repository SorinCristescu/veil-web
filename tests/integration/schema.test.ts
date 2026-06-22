import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { eq } from "drizzle-orm";

describe("schema", () => {
  beforeAll(async () => {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
    await runMigrations();
    // Clean up test data so the test is idempotent across repeated runs.
    await db.delete(users).where(eq(users.clerkId, "user_test_1"));
  });

  it("inserts and reads a user with default role 'player'", async () => {
    await db.insert(users).values({ clerkId: "user_test_1", displayName: "Ana" });
    const [row] = await db.select().from(users).where(eq(users.clerkId, "user_test_1"));
    expect(row.role).toBe("player");
    expect(row.locale).toBe("en");
  });
});
