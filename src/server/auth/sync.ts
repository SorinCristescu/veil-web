import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { eq } from "drizzle-orm";

export const ROLES = ["player", "creator", "admin", "merchant"] as const;
export type Role = (typeof ROLES)[number];

export interface SyncInput {
  clerkId: string;
  displayName?: string | null;
  locale?: string | null;
  role?: Role;
}

export async function upsertUserFromClerk(input: SyncInput): Promise<{ id: string; role: Role }> {
  const [existing] = await db.select().from(users).where(eq(users.clerkId, input.clerkId));

  if (!existing) {
    const [created] = await db
      .insert(users)
      .values({
        clerkId: input.clerkId,
        displayName: input.displayName ?? null,
        locale: input.locale ?? "en",
        role: input.role ?? "player",
      })
      .returning({ id: users.id, role: users.role });
    return { id: created.id, role: created.role as Role };
  }

  const [updated] = await db
    .update(users)
    .set({
      displayName: input.displayName ?? existing.displayName,
      locale: input.locale ?? existing.locale,
      role: input.role ?? (existing.role as Role),
      updatedAt: new Date(),
    })
    .where(eq(users.clerkId, input.clerkId))
    .returning({ id: users.id, role: users.role });
  return { id: updated.id, role: updated.role as Role };
}
