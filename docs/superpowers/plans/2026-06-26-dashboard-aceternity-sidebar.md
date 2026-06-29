# Dashboard Aceternity Sidebar + Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the dashboard's fixed icon rail with the Aceternity hover-expand sidebar, move language/theme/logout into a new shared `/settings` page, and trim the top bar to the workspace name + bell.

**Architecture:** A new reusable Aceternity sidebar primitive (`ui/sidebar.tsx`) provides a `SidebarProvider`/`useSidebar` context, a hover-expand `DesktopSidebar`, and a mobile slide-in `MobileSidebar` overlay. `WorkspaceShell` wraps everything in `SidebarProvider`, renders a new `AppSidebar` composition (logo + Player/Studio/Merchant/Admin links + avatar→settings button) and the trimmed `AppTopbar` (whose `md:hidden` hamburger opens the mobile overlay). A new `/settings` route reuses the shell and hosts account info, the language/theme toggles, and sign-out.

**Tech Stack:** Next.js 16 (App Router, RSC), React 19, `motion` v12 (`motion/react`), Tailwind v4, Clerk, shadcn-style UI components, Vitest.

## Global Constraints

- Motion import path is `motion/react` (the `motion` v12 package), never `framer-motion`.
- Use the local `cn` util from `@/lib/utils` for class merging.
- Sidebar item order is exactly: Player → Creator Studio → Merchant Portal → Admin Console (admin only) → avatar/Settings button.
- Player, Creator Studio, and Merchant Portal are shown to every signed-in user; Admin Console only when the user has the `admin` role.
- Client components that read sidebar state must be descendants of `SidebarProvider`.
- Verification commands: typecheck `npx tsc --noEmit`; unit tests `npm test`; build `npm run build`. There is no separate lint script.

---

### Task 1: Reorder workspaces so Player is first

**Files:**
- Modify: `src/components/dashboard/workspaces.ts:15-20`
- Test: `tests/unit/workspaces.test.ts` (create)

**Interfaces:**
- Consumes: existing `WORKSPACES`, `accessibleWorkspaceKeys`, `WorkspaceKey` from `workspaces.ts`.
- Produces: `WORKSPACES` array reordered to `["play", "studio", "merchant", "admin"]`; `accessibleWorkspaceKeys(roles)` set-membership unchanged.

- [ ] **Step 1: Write the failing test**

Create `tests/unit/workspaces.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { WORKSPACES, accessibleWorkspaceKeys } from "@/components/dashboard/workspaces";

describe("WORKSPACES order", () => {
  it("lists Player first, then Studio, Merchant, Admin", () => {
    expect(WORKSPACES.map((w) => w.key)).toEqual(["play", "studio", "merchant", "admin"]);
  });
});

describe("accessibleWorkspaceKeys", () => {
  it("gives a plain player only the play workspace", () => {
    expect(accessibleWorkspaceKeys(["player"])).toEqual(["play"]);
  });

  it("gives a creator play + studio", () => {
    expect(accessibleWorkspaceKeys(["creator"]).sort()).toEqual(["play", "studio"]);
  });

  it("gives an admin every workspace", () => {
    expect(accessibleWorkspaceKeys(["admin"]).sort()).toEqual(["admin", "merchant", "play", "studio"]);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- workspaces`
Expected: FAIL on the order assertion (`["studio","play","merchant","admin"]` !== `["play","studio","merchant","admin"]`).

- [ ] **Step 3: Reorder the array**

In `src/components/dashboard/workspaces.ts`, change the `WORKSPACES` array so Player is first:

```ts
export const WORKSPACES: Workspace[] = [
  { key: "play", label: "Player", href: "/account", icon: MapPin, roles: ["player", "creator", "merchant"] },
  { key: "studio", label: "Creator Studio", href: "/studio", icon: PencilRuler, roles: ["creator"] },
  { key: "merchant", label: "Merchant Portal", href: "/merchant", icon: Store, roles: ["merchant"] },
  { key: "admin", label: "Admin Console", href: "/admin", icon: Shield, roles: [] },
];
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npm test`
Expected: PASS (new `workspaces` test and the existing `roles` test both green).

- [ ] **Step 5: Commit**

```bash
git add src/components/dashboard/workspaces.ts tests/unit/workspaces.test.ts
git commit -m "refactor(dashboard): order workspaces with Player first"
```

---

### Task 2: Aceternity sidebar primitive

**Files:**
- Create: `src/components/ui/sidebar.tsx`

**Interfaces:**
- Produces:
  - `useSidebar(): { open: boolean; setOpen: React.Dispatch<React.SetStateAction<boolean>>; animate: boolean }`
  - `SidebarProvider({ children, open?, setOpen?, animate? })`
  - `Sidebar({ children, open?, setOpen?, animate? })`
  - `SidebarBody(props: React.ComponentProps<typeof motion.div>)` — renders `DesktopSidebar` + `MobileSidebar`
  - `DesktopSidebar`, `MobileSidebar`
  - `SidebarLink({ link: { label: string; href: string; icon: React.ReactNode }; className?: string; onClick?: () => void })`

- [ ] **Step 1: Write the primitive**

Create `src/components/ui/sidebar.tsx`:

```tsx
"use client";

import { createContext, useContext, useState, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

type SidebarContextValue = {
  open: boolean;
  setOpen: React.Dispatch<React.SetStateAction<boolean>>;
  animate: boolean;
};

const SidebarContext = createContext<SidebarContextValue | undefined>(undefined);

export function useSidebar(): SidebarContextValue {
  const context = useContext(SidebarContext);
  if (!context) throw new Error("useSidebar must be used within a SidebarProvider");
  return context;
}

export function SidebarProvider({
  children,
  open: openProp,
  setOpen: setOpenProp,
  animate = true,
}: {
  children: ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) {
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const setOpen = setOpenProp ?? setOpenState;
  return <SidebarContext.Provider value={{ open, setOpen, animate }}>{children}</SidebarContext.Provider>;
}

export function Sidebar({
  children,
  open,
  setOpen,
  animate,
}: {
  children: ReactNode;
  open?: boolean;
  setOpen?: React.Dispatch<React.SetStateAction<boolean>>;
  animate?: boolean;
}) {
  return (
    <SidebarProvider open={open} setOpen={setOpen} animate={animate}>
      {children}
    </SidebarProvider>
  );
}

export function SidebarBody(props: React.ComponentProps<typeof motion.div>) {
  return (
    <>
      <DesktopSidebar {...props} />
      <MobileSidebar className={props.className as string}>{props.children}</MobileSidebar>
    </>
  );
}

export function DesktopSidebar({ className, children, ...props }: React.ComponentProps<typeof motion.div>) {
  const { open, setOpen, animate } = useSidebar();
  return (
    <motion.div
      className={cn(
        "hidden h-full w-[300px] shrink-0 flex-col bg-sidebar px-4 py-5 md:flex",
        className,
      )}
      animate={{ width: animate ? (open ? "300px" : "68px") : "300px" }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      {...props}
    >
      {children}
    </motion.div>
  );
}

export function MobileSidebar({ className, children }: { className?: string; children?: ReactNode }) {
  const { open, setOpen } = useSidebar();
  return (
    <AnimatePresence>
      {open ? (
        <motion.div
          initial={{ x: "-100%", opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: "-100%", opacity: 0 }}
          transition={{ duration: 0.3, ease: "easeInOut" }}
          className={cn(
            "fixed inset-0 z-[100] flex h-full w-full flex-col bg-sidebar p-8 md:hidden",
            className,
          )}
        >
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="absolute right-6 top-6 text-foreground"
          >
            <X className="size-5" />
          </button>
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

export function SidebarLink({
  link,
  className,
  onClick,
}: {
  link: { label: string; href: string; icon: ReactNode };
  className?: string;
  onClick?: () => void;
}) {
  const { open, animate } = useSidebar();
  return (
    <Link
      href={link.href}
      onClick={onClick}
      className={cn("group/sidebar flex items-center gap-2 py-2", className)}
    >
      {link.icon}
      <motion.span
        animate={{
          display: animate ? (open ? "inline-block" : "none") : "inline-block",
          opacity: animate ? (open ? 1 : 0) : 1,
        }}
        className="whitespace-pre text-sm transition duration-150 group-hover/sidebar:translate-x-1"
      >
        {link.label}
      </motion.span>
    </Link>
  );
}
```

Notes that matter for later tasks:
- `DesktopSidebar` is `hidden md:flex`; `MobileSidebar` overlay is `md:hidden`. They share `open`, but only one is visible per breakpoint, so desktop hover and mobile hamburger never conflict.
- `SidebarLink`'s label has **no explicit text color** — it inherits from the row's `className`, so active/inactive coloring is controlled by the caller (Task 3).

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS (no errors in `sidebar.tsx`).

- [ ] **Step 3: Commit**

```bash
git add src/components/ui/sidebar.tsx
git commit -m "feat(ui): Aceternity hover-expand sidebar primitive"
```

---

### Task 3: AppSidebar composition (replaces AppRail)

**Files:**
- Create: `src/components/dashboard/app-sidebar.tsx`

**Interfaces:**
- Consumes: `SidebarBody`, `SidebarLink`, `useSidebar` (Task 2); `WORKSPACES`, `workspaceForPath` (Task 1); `Avatar`, `AvatarImage`, `AvatarFallback` from `@/components/ui/avatar`.
- Produces: `AppSidebar({ isAdmin: boolean; name: string | null; email: string | null; initials: string; avatarUrl: string | null })`. Must be rendered inside a `SidebarProvider` (Task 5 provides it).

- [ ] **Step 1: Write the component**

Create `src/components/dashboard/app-sidebar.tsx`:

```tsx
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
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS. (`AppSidebar` is not yet imported anywhere — that's wired in Task 5.)

- [ ] **Step 3: Commit**

```bash
git add src/components/dashboard/app-sidebar.tsx
git commit -m "feat(dashboard): AppSidebar composition for the Aceternity rail"
```

---

### Task 4: Trim AppTopbar and add the mobile hamburger

**Files:**
- Modify: `src/components/dashboard/app-topbar.tsx` (full rewrite)

**Interfaces:**
- Consumes: `useSidebar` (Task 2); `workspaceForPath` (Task 1).
- Produces: `AppTopbar()` — **no props** (the `initials` prop is removed; Task 5 updates the caller).

- [ ] **Step 1: Rewrite the topbar**

Replace the contents of `src/components/dashboard/app-topbar.tsx` with:

```tsx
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
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: FAIL — `workspace-shell.tsx` still passes `initials` to `AppTopbar`. This is expected and fixed in Task 5. (The error must be ONLY about the `initials` prop on `AppTopbar`.)

- [ ] **Step 3: Commit**

```bash
git add src/components/dashboard/app-topbar.tsx
git commit -m "feat(dashboard): trim topbar to workspace name + bell + mobile menu"
```

---

### Task 5: Wire WorkspaceShell to the new sidebar; extract initials util; delete AppRail

**Files:**
- Create: `src/lib/initials.ts`
- Modify: `src/components/dashboard/workspace-shell.tsx` (full rewrite)
- Delete: `src/components/dashboard/app-rail.tsx`

**Interfaces:**
- Consumes: `SidebarProvider` (Task 2), `AppSidebar` (Task 3), `AppTopbar` (Task 4), `accessibleWorkspaceKeys` no longer needed here.
- Produces: `initialsFrom(name, fallback): string` from `@/lib/initials`; `WorkspaceShell` renders provider + sidebar + topbar.

- [ ] **Step 1: Create the shared initials util**

Create `src/lib/initials.ts`:

```ts
/** First letters of up to the first two name words, uppercased; `fallback` if empty. */
export function initialsFrom(name: string | null | undefined, fallback: string): string {
  if (!name) return fallback;
  const parts = name.trim().split(/\s+/).slice(0, 2);
  const value = parts.map((p) => p[0]?.toUpperCase() ?? "").join("");
  return value || fallback;
}
```

- [ ] **Step 2: Rewrite WorkspaceShell**

Replace the contents of `src/components/dashboard/workspace-shell.tsx` with:

```tsx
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
```

- [ ] **Step 3: Delete the old rail**

Run: `git rm src/components/dashboard/app-rail.tsx`
Expected: file removed. (It was only imported by `workspace-shell.tsx`, which no longer references it.)

- [ ] **Step 4: Typecheck**

Run: `npx tsc --noEmit`
Expected: PASS — the Task 4 `initials`-prop error is now resolved and nothing imports `app-rail`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/initials.ts src/components/dashboard/workspace-shell.tsx
git commit -m "feat(dashboard): mount Aceternity sidebar in WorkspaceShell, drop AppRail"
```

---

### Task 6: Settings page (account info + preferences + sign-out)

**Files:**
- Create: `src/app/(settings)/settings/layout.tsx`
- Create: `src/app/(settings)/settings/sign-out-button.tsx`
- Create: `src/app/(settings)/settings/page.tsx`

**Interfaces:**
- Consumes: `WorkspaceShell` (Task 5), `initialsFrom` (Task 5), `PageHead`/`DashCard` from `@/components/dashboard/widgets`, `LanguageToggle`, `ThemeToggle`, `Avatar*`, `Badge`, Clerk `currentUser`, `getCurrentUser`.
- Produces: the `/settings` route (already covered by the protected matcher `"/settings(.*)"` in `src/proxy.ts`).

- [ ] **Step 1: Create the layout**

Create `src/app/(settings)/settings/layout.tsx`:

```tsx
import type { ReactNode } from "react";
import { WorkspaceShell } from "@/components/dashboard/workspace-shell";

export default function SettingsLayout({ children }: { children: ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
```

- [ ] **Step 2: Create the sign-out button (client)**

Create `src/app/(settings)/settings/sign-out-button.tsx`:

```tsx
"use client";

import { useClerk } from "@clerk/nextjs";
import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SignOutButton() {
  const { signOut } = useClerk();
  return (
    <Button variant="outline" onClick={() => signOut({ redirectUrl: "/" })}>
      <LogOut className="size-4" />
      Sign out
    </Button>
  );
}
```

- [ ] **Step 3: Create the page**

Create `src/app/(settings)/settings/page.tsx`:

```tsx
import { currentUser } from "@clerk/nextjs/server";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { DashCard, PageHead } from "@/components/dashboard/widgets";
import { getCurrentUser } from "@/server/auth/roles";
import { initialsFrom } from "@/lib/initials";
import { SignOutButton } from "./sign-out-button";

export default async function SettingsPage() {
  const [user, clerk] = await Promise.all([getCurrentUser(), currentUser()]);
  const name = clerk?.fullName ?? clerk?.username ?? clerk?.firstName ?? "You";
  const email = clerk?.primaryEmailAddress?.emailAddress ?? "—";
  const avatarUrl = clerk?.imageUrl ?? null;
  const initials = initialsFrom(name, email[0]?.toUpperCase() ?? "V");
  const roles = user?.roles ?? ["player"];

  return (
    <>
      <PageHead eyebrow="Account" title="Settings" subtitle="Manage your account and preferences." />

      <div className="grid grid-cols-1 gap-[18px] lg:grid-cols-2">
        <DashCard title="Account">
          <div className="flex items-center gap-4">
            <Avatar className="size-14">
              {avatarUrl ? <AvatarImage src={avatarUrl} alt={name} /> : null}
              <AvatarFallback className="bg-secondary text-secondary-foreground">{initials}</AvatarFallback>
            </Avatar>
            <div className="min-w-0">
              <div className="truncate font-serif text-lg text-heading">{name}</div>
              <div className="truncate text-sm text-muted-foreground">{email}</div>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {roles.map((r) => (
              <Badge key={r} variant="secondary" className="capitalize">
                {r}
              </Badge>
            ))}
          </div>
        </DashCard>

        <DashCard title="Preferences">
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm text-heading">Language</div>
                <div className="text-xs text-muted-foreground">Interface language.</div>
              </div>
              <LanguageToggle />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm text-heading">Theme</div>
                <div className="text-xs text-muted-foreground">Light or dark appearance.</div>
              </div>
              <ThemeToggle />
            </div>
          </div>
        </DashCard>
      </div>

      <div className="mt-[18px]">
        <DashCard title="Session">
          <p className="mb-4 text-sm text-muted-foreground">Sign out of your Veil account on this device.</p>
          <SignOutButton />
        </DashCard>
      </div>
    </>
  );
}
```

- [ ] **Step 4: Typecheck and build**

Run: `npx tsc --noEmit && npm run build`
Expected: PASS — `/settings` compiles as a route under the shell.

- [ ] **Step 5: Manual verification**

Run: `npm run dev`, sign in, then check:
- `/account` desktop: rail collapsed to icons; hovering expands it to show labels (Player, Creator Studio, Merchant Portal, [Admin if admin], Settings).
- Active item highlighted on each of `/account`, `/studio`, `/merchant`, `/settings`.
- Avatar button (bottom) navigates to `/settings`.
- `/settings`: account info (name/email/role badges), Language + Theme toggles work, Sign out returns to `/`.
- Top bar shows `Workspace · <name>` and the bell; no search box.
- Mobile width (<768px): top bar shows a hamburger; tapping it slides the overlay in with labels; tapping a link or the X closes it.

- [ ] **Step 6: Commit**

```bash
git add "src/app/(settings)"
git commit -m "feat(settings): account info, language/theme toggles, sign out"
```

---

## Self-Review

**Spec coverage:**
- Aceternity sidebar primitive → Task 2. ✔
- Adapt existing dashboard components (rail→AppSidebar, topbar trim, shell) → Tasks 3, 4, 5. ✔
- Settings page with language + theme + logout + account info → Task 6. ✔
- Sidebar order Player → Studio → Merchant → avatar/Settings, Admin admins-only after Merchant → Tasks 1 (order) + 3 (render + admin gate + avatar button). ✔
- Show all three core items to everyone (RoleGate handles enablement, unchanged) → Task 3 filter. ✔
- Remove search, keep workspace name + bell → Task 4. ✔
- Shared `/settings` route under the shell, auth-protected → Task 6 (+ existing `proxy.ts` matcher). ✔

**Placeholder scan:** No TBD/TODO; every code step shows full content. ✔

**Type consistency:** `useSidebar` returns `{ open, setOpen, animate }` (Tasks 2,3,4); `AppSidebar` props `{ isAdmin, name, email, initials, avatarUrl }` produced in Task 3, consumed in Task 5; `AppTopbar` is prop-less (Task 4) and called prop-less (Task 5); `initialsFrom` signature created in Task 5 and reused in Task 6; `SidebarLink` accepts `{ link, className, onClick }` (Task 2) and is called with exactly those (Task 3). ✔

**Note on intermediate typecheck:** Task 4 intentionally leaves the tree non-compiling (the `initials` prop mismatch) until Task 5 removes the prop at the call site. This is called out in Task 4 Step 2 and resolved in Task 5 Step 4. If executing tasks in isolation, run Tasks 4 and 5 together before relying on a green `tsc`.
