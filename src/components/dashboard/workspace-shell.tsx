import type { ReactNode } from "react";
import { currentUser } from "@clerk/nextjs/server";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getCurrentUser } from "@/server/auth/roles";
import { accessibleWorkspaceKeys } from "./workspaces";
import { AppRail } from "./app-rail";
import { AppTopbar } from "./app-topbar";

function initialsFrom(name: string | null | undefined, fallback: string): string {
  if (!name) return fallback;
  const parts = name.trim().split(/\s+/).slice(0, 2);
  const value = parts.map((p) => p[0]?.toUpperCase() ?? "").join("");
  return value || fallback;
}

export async function WorkspaceShell({ children }: { children: ReactNode }) {
  const [user, clerk] = await Promise.all([getCurrentUser(), currentUser()]);
  const role = user?.role ?? "player";
  const accessible = accessibleWorkspaceKeys(role);
  const name = clerk?.fullName ?? clerk?.username ?? clerk?.firstName ?? null;
  const initials = initialsFrom(name, clerk?.primaryEmailAddress?.emailAddress?.[0]?.toUpperCase() ?? "V");

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-dvh bg-background">
        <AppRail accessible={accessible} />
        <div className="flex min-w-0 flex-1 flex-col">
          <AppTopbar initials={initials} />
          <main className="flex-1 px-6 py-8">
            <div className="mx-auto w-full max-w-[1280px]">{children}</div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}
