import { auth } from "@clerk/nextjs/server";
import { normalizeRoles, type Role } from "./sync";

export class UnauthorizedError extends Error {
  constructor() {
    super("Not authenticated");
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(required: Role) {
    super(`Requires role: ${required}`);
    this.name = "ForbiddenError";
  }
}

export interface CurrentUser {
  clerkId: string;
  roles: Role[];
  onboarded: boolean;
}

/** Session-token shape we read from Clerk's `metadata` claim. */
type RoleMetadata = {
  roles?: string[];
  /** Legacy single-role claim, still accepted as a fallback. */
  role?: string;
  onboarded?: boolean;
};

/**
 * Whether a user holds a role. `admin` is an escalation that satisfies every
 * requirement. Pure + unit-testable without Clerk.
 */
export function hasRole(user: CurrentUser | null, role: Role): boolean {
  if (!user) return false;
  return user.roles.includes("admin") || user.roles.includes(role);
}

/** Pure authz check. Throws when the user is missing or lacks the role. */
export function assertRole(user: CurrentUser | null, required: Role): CurrentUser {
  if (!user) throw new UnauthorizedError();
  if (!hasRole(user, required)) throw new ForbiddenError(required);
  return user;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const { userId, sessionClaims } = await auth();
  if (!userId) return null;
  const metadata = (sessionClaims?.metadata as RoleMetadata | undefined) ?? {};
  // Prefer the multi-role claim; fall back to the legacy single `role`.
  const roles = normalizeRoles(metadata.roles ?? (metadata.role ? [metadata.role] : undefined));
  return { clerkId: userId, roles, onboarded: metadata.onboarded === true };
}

export async function requireRole(required: Role): Promise<CurrentUser> {
  const user = await getCurrentUser();
  return assertRole(user, required);
}
