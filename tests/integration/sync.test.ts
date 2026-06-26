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

  it("inserts a new user then adds roles on repeat", async () => {
    const first = await upsertUserFromClerk({ clerkId: "user_sync_1", displayName: "Ben" });
    expect(first.roles).toEqual(["player"]);
    expect(first.onboarded).toBe(false);

    const second = await upsertUserFromClerk({
      clerkId: "user_sync_1",
      roles: ["creator"],
      onboarded: true,
    });
    expect(second.id).toBe(first.id);
    // player is always retained; onboarded flips true.
    expect(second.roles).toEqual(["player", "creator"]);
    expect(second.onboarded).toBe(true);

    const [row] = await db.select().from(users).where(eq(users.clerkId, "user_sync_1"));
    expect(row.roles).toEqual(["player", "creator"]);
    // legacy single-role column tracks the representative (highest-priority) role.
    expect(row.role).toBe("creator");
    expect(row.onboarded).toBe(true);
  });
});
