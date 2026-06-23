import { db } from "@/server/db/client";
import { auditLog } from "@/server/db/schema";

type DbLike = Pick<typeof db, "insert">;

export interface AuditEntry {
  actorClerkId: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Append an audit entry. Pass `tx` to record atomically inside a caller's
 * transaction. Audit rows are never updated or deleted by app code.
 */
export async function recordAudit(entry: AuditEntry, tx: DbLike = db): Promise<void> {
  await tx.insert(auditLog).values({
    actorClerkId: entry.actorClerkId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    metadata: entry.metadata,
  });
}
