"use client";

import { usePathname } from "next/navigation";
import { useClerk } from "@clerk/nextjs";
import { Bell, LogOut, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ThemeToggle } from "@/components/theme-toggle";
import { LanguageToggle } from "@/components/language-toggle";
import { workspaceForPath } from "./workspaces";

export function AppTopbar({ initials }: { initials: string }) {
  const pathname = usePathname();
  const workspace = workspaceForPath(pathname);
  const { signOut } = useClerk();

  return (
    <header className="sticky top-0 z-40 flex h-16 items-center gap-4 border-b border-border/60 bg-background/80 px-6 backdrop-blur-md">
      <p className="font-[family-name:var(--font-grotesk)] text-sm text-muted-foreground">
        Workspace · <span className="text-foreground">{workspace?.label ?? "Veil"}</span>
      </p>

      <div className="relative ml-auto hidden w-64 md:block">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search…" className="pl-9" aria-label="Search" />
      </div>

      <Button variant="ghost" size="icon" className="relative ml-auto md:ml-0" aria-label="Notifications">
        <Bell className="size-5" />
        <span className="absolute right-2 top-2 size-1.5 rounded-full bg-primary" aria-hidden />
      </Button>

      <LanguageToggle className="hidden sm:inline-flex" />
      <ThemeToggle />

      <Avatar className="size-9">
        <AvatarFallback className="bg-secondary text-xs text-secondary-foreground">{initials}</AvatarFallback>
      </Avatar>

      <Button
        variant="ghost"
        size="icon"
        onClick={() => signOut({ redirectUrl: "/" })}
        aria-label="Sign out"
      >
        <LogOut className="size-5" />
      </Button>
    </header>
  );
}
