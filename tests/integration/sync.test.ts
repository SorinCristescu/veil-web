import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { upsertUserFromClerk } from "@/server/auth/sync";
import { eq } from "drizzle-orm";

describe("upsertUserFromClerk", () => {
  beforeAll(async () => {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
    await runMigrations();
    // Clean up test fixtures so the suite is idempotent across runs.
    await db.delete(users).where(eq(users.clerkId, "user_sync_1"));
  });

  it("inserts a new user then updates role on repeat", async () => {
    const first = await upsertUserFromClerk({ clerkId: "user_sync_1", displayName: "Ben" });
    expect(first.role).toBe("player");

    const second = await upsertUserFromClerk({ clerkId: "user_sync_1", role: "creator" });
    expect(second.id).toBe(first.id);
    expect(second.role).toBe("creator");

    const [row] = await db.select().from(users).where(eq(users.clerkId, "user_sync_1"));
    expect(row.role).toBe("creator");
  });
});
