import type { ReactNode } from "react";
import { requireRole } from "@/server/auth/roles";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";

export default async function StudioLayout({ children }: { children: ReactNode }) {
  await requireRole("creator");
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
