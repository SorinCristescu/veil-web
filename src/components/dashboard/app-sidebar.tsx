"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SidebarBody, SidebarLink, useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { WORKSPACES, workspaceForPath } from "./workspaces";

const activeRow = "bg-sidebar-primary text-sidebar-primary-foreground";
const inactiveRow =
  "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground";

export function AppSidebar({
  isAdmin,
  name,
  email,
  initials,
  avatarUrl,
}: {
  isAdmin: boolean;
  name: string | null;
  email: string | null;
  initials: string;
  avatarUrl: string | null;
}) {
  const pathname = usePathname();
  const active = workspaceForPath(pathname);
  const settingsActive = pathname.startsWith("/settings");
  const { open, animate, setOpen } = useSidebar();
  const close = () => setOpen(false);
  const items = WORKSPACES.filter((w) => (w.key === "admin" ? isAdmin : true));

  const labelAnimate = {
    opacity: animate ? (open ? 1 : 0) : 1,
    display: animate ? (open ? ("inline-block" as const) : ("none" as const)) : ("inline-block" as const),
  };

  return (
    <SidebarBody className="justify-between gap-6 md:sticky md:top-0 md:h-dvh md:border-r md:border-sidebar-border">
      <div className="flex flex-1 flex-col overflow-x-hidden">
        <Link href="/" onClick={close} aria-label="Veil home" className="mb-6 flex items-center gap-2 px-1.5">
          <Image
            src="/brand/veil-mark-light.png"
            alt=""
            width={32}
            height={32}
            className="block size-8 w-auto shrink-0 dark:hidden"
          />
          <Image
            src="/brand/veil-mark-dark.png"
            alt=""
            width={32}
            height={32}
            className="hidden size-8 w-auto shrink-0 dark:block"
          />
          <motion.span
            animate={labelAnimate}
            className="whitespace-pre font-[family-name:var(--font-serif)] text-lg text-heading"
          >
            Veil
          </motion.span>
        </Link>

        <nav className="flex flex-col gap-1">
          {items.map((w) => {
            const Icon = w.icon;
            const isActive = active?.key === w.key;
            return (
              <SidebarLink
                key={w.key}
                onClick={close}
                active={isActive}
                className={cn("rounded-lg px-2 transition-colors", isActive ? activeRow : inactiveRow)}
                link={{ label: w.label, href: w.href, icon: <Icon className="size-5 shrink-0" /> }}
              />
            );
          })}
        </nav>
      </div>

      <Link
        href="/settings"
        onClick={close}
        aria-label="Settings"
        aria-current={settingsActive ? "page" : undefined}
        title={email ?? undefined}
        className={cn(
          "flex items-center gap-2 rounded-lg px-2 py-2 transition-colors",
          settingsActive ? activeRow : inactiveRow,
        )}
      >
        <Avatar className="size-7 shrink-0">
          {avatarUrl ? <AvatarImage src={avatarUrl} alt={name ?? "You"} /> : null}
          <AvatarFallback className="bg-secondary text-xs text-secondary-foreground">{initials}</AvatarFallback>
        </Avatar>
        <motion.span animate={labelAnimate} className="whitespace-pre text-sm">
          Settings
        </motion.span>
      </Link>
    </SidebarBody>
  );
}
