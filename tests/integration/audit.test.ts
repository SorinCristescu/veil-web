import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { auditLog } from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { recordAudit } from "@/server/audit/audit";
import { eq, and, desc } from "drizzle-orm";

// Use a unique-per-run entity ID so the test is idempotent without deleting rows
// (audit_log is append-only at the DB level — DELETE is rejected by a trigger).
const RUN_ENTITY_ID = `ver_audit_${Date.now()}`;

describe("recordAudit", () => {
  beforeAll(async () => {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
    await runMigrations();
  });

  it("writes an append-only audit entry", async () => {
    await recordAudit({
      actorClerkId: "user_admin_1",
      action: "game.approved",
      entityType: "game_version",
      entityId: RUN_ENTITY_ID,
      metadata: { note: "looks good" },
    });
    const rows = await db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.entityId, RUN_ENTITY_ID), eq(auditLog.action, "game.approved")))
      .orderBy(desc(auditLog.createdAt))
      .limit(1);
    expect(rows).toHaveLength(1);
    expect(rows[0].action).toBe("game.approved");
    expect(rows[0].metadata).toEqual({ note: "looks good" });
  });
});
