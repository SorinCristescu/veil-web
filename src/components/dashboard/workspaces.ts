import { Compass, PencilRuler, Shield, Store, type LucideIcon } from "lucide-react";
import type { Role } from "@/server/auth/sync";

export type WorkspaceKey = "studio" | "play" | "merchant" | "admin";

export type Workspace = {
  key: WorkspaceKey;
  label: string;
  href: string;
  icon: LucideIcon;
  /** Roles that grant access to this workspace. `admin` always sees everything. */
  roles: Role[];
};

export const WORKSPACES: Workspace[] = [
  { key: "play", label: "Player", href: "/account", icon: Compass, roles: ["player", "creator", "merchant"] },
  { key: "studio", label: "Creator Studio", href: "/studio", icon: PencilRuler, roles: ["creator"] },
  { key: "merchant", label: "Merchant Portal", href: "/merchant", icon: Store, roles: ["merchant"] },
  { key: "admin", label: "Admin Console", href: "/admin", icon: Shield, roles: [] },
];

/** Workspace keys a set of roles can reach. Admins reach all; everyone can reach Play. */
export function accessibleWorkspaceKeys(roles: Role[]): WorkspaceKey[] {
  if (roles.includes("admin")) return WORKSPACES.map((w) => w.key);
  return WORKSPACES.filter((w) => w.roles.some((r) => roles.includes(r))).map((w) => w.key);
}

/** The workspace that owns a given pathname, for topbar labels and rail highlighting. */
export function workspaceForPath(pathname: string): Workspace | undefined {
  if (pathname.startsWith("/studio")) return WORKSPACES.find((w) => w.key === "studio");
  if (pathname.startsWith("/merchant")) return WORKSPACES.find((w) => w.key === "merchant");
  if (pathname.startsWith("/admin")) return WORKSPACES.find((w) => w.key === "admin");
  if (pathname.startsWith("/account")) return WORKSPACES.find((w) => w.key === "play");
  return undefined;
}
