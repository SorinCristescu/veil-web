import type { ReactNode } from "react";
import { getCurrentUser, hasRole } from "@/server/auth/roles";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";
import { RoleGate } from "@/components/auth/role-gate";

export default async function StudioLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  return (
    <WorkspaceShell>
      <RoleGate role="creator" hasAccess={hasRole(user, "creator")}>
        {children}
      </RoleGate>
    </WorkspaceShell>
  );
}
