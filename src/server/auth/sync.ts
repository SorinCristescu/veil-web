import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { eq } from "drizzle-orm";

export const ROLES = ["player", "creator", "admin", "merchant"] as const;
export type Role = (typeof ROLES)[number];

/** Roles in descending privilege; used to pick a representative legacy `role`. */
const ROLE_PRIORITY: Role[] = ["admin", "creator", "merchant", "player"];

/** Normalise an arbitrary roles list: dedupe, keep only valid roles, always include player. */
export function normalizeRoles(input: readonly string[] | undefined | null): Role[] {
  const valid = (input ?? []).filter((r): r is Role => (ROLES as readonly string[]).includes(r));
  return Array.from(new Set<Role>(["player", ...valid]));
}

/** The single representative role for the legacy `users.role` column. */
export function primaryRole(roles: readonly Role[]): Role {
  return ROLE_PRIORITY.find((r) => roles.includes(r)) ?? "player";
}

export interface SyncInput {
  clerkId: string;
  displayName?: string | null;
  locale?: string | null;
  roles?: Role[];
  onboarded?: boolean;
}

export async function upsertUserFromClerk(
  input: SyncInput,
): Promise<{ id: string; roles: Role[]; onboarded: boolean }> {
  const [existing] = await db.select().from(users).where(eq(users.clerkId, input.clerkId));

  if (!existing) {
    const roles = normalizeRoles(input.roles);
    const [created] = await db
      .insert(users)
      .values({
        clerkId: input.clerkId,
        displayName: input.displayName ?? null,
        locale: input.locale ?? "en",
        role: primaryRole(roles),
        roles,
        onboarded: input.onboarded ?? false,
      })
      .returning({ id: users.id, roles: users.roles, onboarded: users.onboarded });
    return { id: created.id, roles: created.roles as Role[], onboarded: created.onboarded };
  }

  // When roles are supplied, normalise them; otherwise keep the stored set.
  const roles = input.roles ? normalizeRoles(input.roles) : (existing.roles as Role[]);
  const [updated] = await db
    .update(users)
    .set({
      displayName: input.displayName ?? existing.displayName,
      locale: input.locale ?? existing.locale,
      role: primaryRole(roles),
      roles,
      onboarded: input.onboarded ?? existing.onboarded,
      updatedAt: new Date(),
    })
    .where(eq(users.clerkId, input.clerkId))
    .returning({ id: users.id, roles: users.roles, onboarded: users.onboarded });
  return { id: updated.id, roles: updated.roles as Role[], onboarded: updated.onboarded };
}
