import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { auditLog } from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { recordAudit } from "@/server/audit/audit";
import { eq } from "drizzle-orm";

describe("recordAudit", () => {
  beforeAll(async () => {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
    await runMigrations();
    // Clean up test data so the test is idempotent across repeated runs.
    await db.delete(auditLog).where(eq(auditLog.entityId, "ver_123"));
  });

  it("writes an append-only audit entry", async () => {
    await recordAudit({
      actorClerkId: "user_admin_1",
      action: "game.approved",
      entityType: "game_version",
      entityId: "ver_123",
      metadata: { note: "looks good" },
    });
    const rows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, "ver_123"));
    expect(rows).toHaveLength(1);
    expect(rows[0].action).toBe("game.approved");
    expect(rows[0].metadata).toEqual({ note: "looks good" });
  });
});
