import type { ReactNode } from "react";
import { requireRole } from "@/server/auth/roles";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireRole("admin");
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
