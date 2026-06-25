"use client";

import { usePathname } from "next/navigation";
import { Bell, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";
import { workspaceForPath } from "./workspaces";

export function AppTopbar() {
  const pathname = usePathname();
  const { setOpen } = useSidebar();
  const label = pathname.startsWith("/settings") ? "Settings" : workspaceForPath(pathname)?.label ?? "Veil";

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center gap-4 border-b border-border/60 bg-background/80 px-6 backdrop-blur-md">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
      >
        <Menu className="size-5" />
      </Button>

      <p className="font-[family-name:var(--font-grotesk)] text-sm text-muted-foreground">
        Workspace · <span className="text-foreground">{label}</span>
      </p>

      <Button variant="ghost" size="icon" className="relative ml-auto" aria-label="Notifications">
        <Bell className="size-5" />
        <span className="absolute right-2 top-2 size-1.5 rounded-full bg-primary" aria-hidden />
      </Button>
    </header>
  );
}
