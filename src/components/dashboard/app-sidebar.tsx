"use client";

import { Fragment } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { Bell, BookText } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SidebarBody, SidebarLink, useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { WORKSPACES, workspaceForPath } from "./workspaces";

const activeRow = "text-primary";
const inactiveRow = "text-sidebar-foreground/60 hover:text-primary";

export function AppSidebar({
  isAdmin,
  name,
  email,
  initials,
  avatarUrl,
  hasUnread = true,
}: {
  isAdmin: boolean;
  name: string | null;
  email: string | null;
  initials: string;
  avatarUrl: string | null;
  hasUnread?: boolean;
}) {
  const pathname = usePathname();
  const active = workspaceForPath(pathname);
  const settingsActive = pathname.startsWith("/settings");
  const notificationsActive = pathname.startsWith("/notifications");
  const docsActive = pathname.startsWith("/docs");
  const { open, animate, setOpen } = useSidebar();
  // Only collapse on click when the mobile overlay is in use. On desktop the
  // rail's open state is hover-driven, so forcing it closed on navigation makes
  // it flash collapsed → re-expand under the cursor.
  const close = () => {
    if (typeof window !== "undefined" && !window.matchMedia("(min-width: 768px)").matches) {
      setOpen(false);
    }
  };
  const items = WORKSPACES.filter((w) => (w.key === "admin" ? isAdmin : true));

  const labelAnimate = {
    opacity: animate ? (open ? 1 : 0) : 1,
    display: animate ? (open ? ("inline-block" as const) : ("none" as const)) : ("inline-block" as const),
  };

  const notificationsLink = (
    <SidebarLink
      onClick={close}
      active={notificationsActive}
      className={cn("px-1.5 transition-colors", notificationsActive ? activeRow : inactiveRow)}
      link={{
        label: "Notifications",
        href: "/notifications",
        icon: (
          <span className="relative inline-flex shrink-0">
            <motion.span
              className="inline-flex"
              style={{ transformOrigin: "50% 12%" }}
              animate={hasUnread ? { rotate: [0, 14, -12, 10, -7, 5, 0] } : { rotate: 0 }}
              transition={
                hasUnread
                  ? { duration: 1.1, repeat: Infinity, repeatDelay: 2.6, ease: "easeInOut" }
                  : { duration: 0.2 }
              }
            >
              <Bell className="size-6 md:size-[22px]" />
            </motion.span>
            {hasUnread ? (
              <span className="absolute -right-0.5 -top-0.5 size-1.5 rounded-full bg-primary" aria-hidden>
                <span className="absolute inset-0 animate-ping rounded-full bg-primary" />
              </span>
            ) : null}
          </span>
        ),
      }}
    />
  );

  const docsLink = (
    <SidebarLink
      onClick={close}
      active={docsActive}
      className={cn("px-1.5 transition-colors", docsActive ? activeRow : inactiveRow)}
      link={{ label: "Docs", href: "/docs", icon: <BookText className="size-6 shrink-0 md:size-[22px]" /> }}
    />
  );

  return (
    <SidebarBody className="justify-between gap-6 md:sticky md:top-0 md:h-dvh md:border-r md:border-border md:dark:border-sidebar-border">
      <div className="flex flex-1 flex-col overflow-x-hidden">
        <Link href="/" onClick={close} aria-label="Veil home" className="mb-6 flex h-9 items-center px-1.5">
          <Image
            src="/brand/veil-mark-light.png"
            alt=""
            width={24}
            height={24}
            className="block size-6 w-auto shrink-0 dark:hidden"
          />
          <Image
            src="/brand/veil-mark-dark.png"
            alt=""
            width={24}
            height={24}
            className="hidden size-6 w-auto shrink-0 dark:block"
          />
        </Link>

        <nav className="flex flex-1 flex-col justify-center gap-3 md:flex-none md:justify-start md:gap-1">
          {items.map((w) => {
            const Icon = w.icon;
            const isActive = active?.key === w.key;
            return (
              <Fragment key={w.key}>
                <SidebarLink
                  onClick={close}
                  active={isActive}
                  className={cn("px-1.5 transition-colors", isActive ? activeRow : inactiveRow)}
                  link={{ label: w.label, href: w.href, icon: <Icon className="size-6 shrink-0 md:size-[22px]" /> }}
                />
                {w.key === "merchant" ? notificationsLink : null}
              </Fragment>
            );
          })}
          {docsLink}
        </nav>
      </div>

      <Link
        href="/settings"
        onClick={close}
        aria-label="Account"
        aria-current={settingsActive ? "page" : undefined}
        title={email ?? undefined}
        className={cn(
          "flex items-center gap-2 px-1.5 py-2 transition-colors",
          settingsActive ? activeRow : inactiveRow,
        )}
      >
        <Avatar className={cn("size-7 shrink-0", settingsActive && "border-2 border-primary")}>
          {avatarUrl ? <AvatarImage src={avatarUrl} alt={name ?? "You"} /> : null}
          <AvatarFallback className="bg-secondary text-xs text-secondary-foreground">{initials}</AvatarFallback>
        </Avatar>
        <motion.span animate={labelAnimate} className="whitespace-pre text-2xl md:text-sm">
          Account
        </motion.span>
      </Link>
    </SidebarBody>
  );
}
