import type { ReactNode } from "react";
import { requireRole } from "@/server/auth/roles";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireRole("admin");
  return <section data-surface="admin">{children}</section>;
}
