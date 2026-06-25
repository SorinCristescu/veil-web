"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Settings } from "lucide-react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { WORKSPACES, workspaceForPath, type WorkspaceKey } from "./workspaces";

export function AppRail({ accessible }: { accessible: WorkspaceKey[] }) {
  const pathname = usePathname();
  const active = workspaceForPath(pathname);
  const items = WORKSPACES.filter((w) => accessible.includes(w.key));

  return (
    <aside className="sticky top-0 flex h-dvh w-[68px] shrink-0 flex-col items-center gap-2 border-r border-sidebar-border bg-sidebar py-4">
      <Link href="/" className="mb-2 flex size-10 items-center justify-center" aria-label="Veil home">
        <Image src="/brand/veil-marker.svg" alt="Veil" width={24} height={24} className="size-6" />
      </Link>

      <nav className="flex flex-col items-center gap-1.5">
        {items.map((w) => {
          const isActive = active?.key === w.key;
          const Icon = w.icon;
          return (
            <Tooltip key={w.key}>
              <TooltipTrigger asChild>
                <Link
                  href={w.href}
                  aria-label={w.label}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex size-11 items-center justify-center rounded-lg transition-colors",
                    isActive
                      ? "bg-sidebar-primary text-sidebar-primary-foreground"
                      : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                  )}
                >
                  <Icon className="size-5" />
                </Link>
              </TooltipTrigger>
              <TooltipContent side="right">{w.label}</TooltipContent>
            </Tooltip>
          );
        })}
      </nav>

      <div className="mt-auto">
        <Tooltip>
          <TooltipTrigger asChild>
            <Link
              href="/settings"
              aria-label="Settings"
              className="flex size-11 items-center justify-center rounded-lg text-sidebar-foreground/70 transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
            >
              <Settings className="size-5" />
            </Link>
          </TooltipTrigger>
          <TooltipContent side="right">Settings</TooltipContent>
        </Tooltip>
      </div>
    </aside>
  );
}
