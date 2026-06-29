import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";

export default function NotificationsLayout({ children }: { children: ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
