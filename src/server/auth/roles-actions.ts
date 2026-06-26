"use server";

import { auth, clerkClient, currentUser } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { normalizeRoles, upsertUserFromClerk, type Role } from "./sync";
import { getCurrentUser } from "./roles";

/** Roles a user may grant themselves. `admin` is never self-grantable. */
const SELF_GRANTABLE: Role[] = ["creator", "merchant"];

/**
 * Persists the given roles to Clerk's publicMetadata (the gating source of
 * truth) and mirrors them to the DB. `roles` is normalised (deduped, player
 * always retained) and `onboarded` is set true. Returns the stored roles.
 *
 * NOTE: the new metadata only reaches `auth()`/middleware once the session token
 * refreshes. Callers in the browser should `await user.reload()` (Clerk) before
 * navigating so the next request carries the updated claim.
 */
async function persistRoles(clerkId: string, roles: Role[]): Promise<Role[]> {
  const normalized = normalizeRoles(roles);
  const client = await clerkClient();
  await client.users.updateUserMetadata(clerkId, {
    publicMetadata: { roles: normalized, onboarded: true },
  });

  const clerk = await currentUser();
  const displayName = clerk?.fullName ?? clerk?.username ?? clerk?.firstName ?? null;
  await upsertUserFromClerk({ clerkId, displayName, roles: normalized, onboarded: true });
  return normalized;
}

/** First-time onboarding: player + the chosen extra roles; marks the user onboarded. */
export async function completeOnboarding(selected: Role[]): Promise<{ roles: Role[] }> {
  const { userId } = await auth();
  if (!userId) throw new Error("Not authenticated");
  const extras = selected.filter((r) => SELF_GRANTABLE.includes(r));
  const roles = await persistRoles(userId, ["player", ...extras]);
  return { roles };
}

/** Adds a single self-grantable role to the current user, keeping existing roles. */
export async function addRole(role: Role): Promise<{ roles: Role[] }> {
  if (!SELF_GRANTABLE.includes(role)) throw new Error(`Role not self-grantable: ${role}`);
  const { userId } = await auth();
  if (!userId) throw new Error("Not authenticated");
  const current = await getCurrentUser();
  const roles = await persistRoles(userId, [...(current?.roles ?? ["player"]), role]);
  return { roles };
}

/**
 * Permanently deletes the current user's account. Removes the DB record first
 * (so a FK failure aborts before anything is destroyed), then deletes the Clerk
 * user — which invalidates the session. The caller should hard-navigate away.
 */
export async function deleteAccount(): Promise<void> {
  const { userId } = await auth();
  if (!userId) throw new Error("Not authenticated");
  await db.delete(users).where(eq(users.clerkId, userId));
  const client = await clerkClient();
  await client.users.deleteUser(userId);
}
