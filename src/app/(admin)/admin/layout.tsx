import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser, hasRole } from "@/server/auth/roles";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  // Admin is granted manually (not self-serve), so non-admins are sent to their
  // own dashboard rather than shown an enable-role CTA.
  const user = await getCurrentUser();
  if (!hasRole(user, "admin")) redirect("/account");
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
