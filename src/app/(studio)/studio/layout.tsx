import type { ReactNode } from "react";
import { requireRole } from "@/server/auth/roles";

export default async function StudioLayout({ children }: { children: ReactNode }) {
  await requireRole("creator");
  return <section data-surface="studio">{children}</section>;
}
