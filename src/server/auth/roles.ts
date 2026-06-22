import { auth } from "@clerk/nextjs/server";
import type { Role } from "./sync";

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
  role: Role;
}

/** Pure authz check — unit-testable without Clerk. Admins satisfy any requirement. */
export function assertRole(user: CurrentUser | null, required: Role): CurrentUser {
  if (!user) throw new UnauthorizedError();
  if (user.role !== required && user.role !== "admin") throw new ForbiddenError(required);
  return user;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const { userId, sessionClaims } = await auth();
  if (!userId) return null;
  const role = ((sessionClaims?.metadata as { role?: Role } | undefined)?.role ?? "player") as Role;
  return { clerkId: userId, role };
}

export async function requireRole(required: Role): Promise<CurrentUser> {
  const user = await getCurrentUser();
  return assertRole(user, required);
}
