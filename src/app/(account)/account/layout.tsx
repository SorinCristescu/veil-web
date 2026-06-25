import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";

// Any signed-in user can reach the Play workspace; the middleware enforces auth.
export default function AccountLayout({ children }: { children: ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
