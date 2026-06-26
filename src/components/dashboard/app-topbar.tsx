"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useSidebar } from "@/components/ui/sidebar";
import { workspaceForPath } from "./workspaces";

/** Inline workspace-name heading at the top of the main content. On mobile it
 *  swaps to: logo (left) + hamburger (right), with the name hidden — the
 *  hamburger opens the sidebar overlay. */
export function AppTopbar() {
  const pathname = usePathname();
  const { setOpen } = useSidebar();
  const label = pathname.startsWith("/settings")
    ? "Account"
    : pathname.startsWith("/notifications")
      ? "Notifications"
      : workspaceForPath(pathname)?.label ?? "Veil";

  return (
    <div className="mb-6 flex h-9 items-center gap-2 md:-mt-3">
      <Link href="/" aria-label="Veil home" className="flex items-center px-1.5 md:hidden">
        <Image
          src="/brand/veil-mark-light.png"
          alt=""
          width={24}
          height={24}
          className="block size-6 w-auto dark:hidden"
        />
        <Image
          src="/brand/veil-mark-dark.png"
          alt=""
          width={24}
          height={24}
          className="hidden size-6 w-auto dark:block"
        />
      </Link>

      <p className="hidden font-[family-name:var(--font-grotesk)] text-sm font-medium text-foreground md:block dark:text-primary">
        {label}
      </p>

      <Button
        variant="ghost"
        size="icon"
        className="-mr-2 ml-auto md:hidden"
        onClick={() => setOpen(true)}
        aria-label="Open menu"
      >
        <Menu className="size-5" />
      </Button>
    </div>
  );
}
