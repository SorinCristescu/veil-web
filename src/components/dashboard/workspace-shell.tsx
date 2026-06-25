import type { ReactNode } from "react";
import { currentUser } from "@clerk/nextjs/server";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getCurrentUser } from "@/server/auth/roles";
import { initialsFrom } from "@/lib/initials";
import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "./app-sidebar";
import { AppTopbar } from "./app-topbar";

export async function WorkspaceShell({ children }: { children: ReactNode }) {
  const [user, clerk] = await Promise.all([getCurrentUser(), currentUser()]);
  const isAdmin = (user?.roles ?? []).includes("admin");
  const name = clerk?.fullName ?? clerk?.username ?? clerk?.firstName ?? null;
  const email = clerk?.primaryEmailAddress?.emailAddress ?? null;
  const initials = initialsFrom(name, email?.[0]?.toUpperCase() ?? "V");
  const avatarUrl = clerk?.imageUrl ?? null;

  return (
    <TooltipProvider delayDuration={200}>
      <SidebarProvider>
        <div className="flex min-h-dvh bg-background">
          <AppSidebar isAdmin={isAdmin} name={name} email={email} initials={initials} avatarUrl={avatarUrl} />
          <div className="flex min-w-0 flex-1 flex-col">
            <AppTopbar />
            <main className="flex-1 px-6 py-8">
              <div className="mx-auto w-full max-w-[1280px]">{children}</div>
            </main>
          </div>
        </div>
      </SidebarProvider>
    </TooltipProvider>
  );
}
