import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { users, auditLog } from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { recordAudit } from "@/server/audit/audit";
import { eq } from "drizzle-orm";

/** Assert that a promise rejects with an error whose message or cause message matches the pattern. */
async function expectDbError(promise: Promise<unknown>, pattern: RegExp): Promise<void> {
  try {
    await promise;
    throw new Error("Expected promise to reject, but it resolved");
  } catch (err: unknown) {
    const message =
      err instanceof Error
        ? err.message + (err.cause instanceof Error ? " " + err.cause.message : "")
        : String(err);
    expect(message).toMatch(pattern);
  }
}

describe("DB constraints", () => {
  beforeAll(async () => {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
    await runMigrations();
  });

  it("rejects a user insert with an invalid role", async () => {
    await expectDbError(
      // Cast through unknown to satisfy TS strict — we intentionally pass an invalid value.
      db.insert(users).values({
        clerkId: `user_bad_role_${Date.now()}`,
        role: "superadmin" as unknown as "player",
      }),
      /users_role_check|violates check constraint|check constraint/i,
    );
  });

  it("rejects UPDATE on audit_log", async () => {
    const entityId = `constraint_test_update_${Date.now()}`;
    await recordAudit({
      actorClerkId: "user_admin_1",
      action: "test.action",
      entityType: "test",
      entityId,
    });
    const [row] = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, entityId))
      .limit(1);
    await expectDbError(
      db.update(auditLog).set({ action: "tampered" }).where(eq(auditLog.id, row.id)),
      /append-only/i,
    );
  });

  it("rejects DELETE on audit_log", async () => {
    const entityId = `constraint_test_delete_${Date.now()}`;
    await recordAudit({
      actorClerkId: "user_admin_1",
      action: "test.action",
      entityType: "test",
      entityId,
    });
    const [row] = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, entityId))
      .limit(1);
    await expectDbError(
      db.delete(auditLog).where(eq(auditLog.id, row.id)),
      /append-only/i,
    );
  });
});
