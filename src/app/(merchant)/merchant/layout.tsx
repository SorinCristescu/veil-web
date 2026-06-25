import type { ReactNode } from "react";
import { requireRole } from "@/server/auth/roles";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";

export default async function MerchantLayout({ children }: { children: ReactNode }) {
  await requireRole("merchant");
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
