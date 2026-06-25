# Dashboard: Aceternity sidebar + Settings page

**Date:** 2026-06-26
**Status:** Approved (design)

## Summary

Replace the dashboard's fixed 68px icon rail (`AppRail`) with the
[Aceternity UI sidebar](https://ui.aceternity.com/components/sidebar): a hover-to-expand
rail on desktop and a slide-in overlay on mobile, with animated labels. Move the
language switch, theme switch, and sign-out out of the top bar into a new shared
**Settings** page reachable from a user avatar button at the bottom of the sidebar. Strip
the top bar down to the workspace name plus the notification bell.

The shell (`WorkspaceShell`) is shared by every dashboard route group — `/account`,
`/studio`, `/merchant`, `/admin`, and the new `/settings` — so all of them get the new
sidebar and trimmed top bar in one change.

## Decisions (resolved during brainstorming)

- **Settings route:** one shared `/settings` page wrapped in `WorkspaceShell`, reached via
  the sidebar avatar button.
- **Admin item:** shown only to admins, positioned after Merchant Portal.
- **Core item visibility:** Player, Creator Studio, and Merchant Portal are shown to
  everyone. Clicking a workspace the user lacks renders the existing `RoleGate` "enable
  this role" CTA (additive role enablement). Acts as discovery.
- **Top bar contents:** workspace name + notification bell only. Search input, language
  toggle, theme toggle, avatar, and logout are removed from it.

## Components

### 1. `src/components/ui/sidebar.tsx` — Aceternity primitive (new)

Faithful port of the Aceternity sidebar, adapted to this project's tooling (`motion` v12
via `motion/react`, the local `cn` util):

- `SidebarProvider` — context value `{ open, setOpen, animate }`. Supports controlled
  (`open` / `setOpen` props) and uncontrolled (internal `useState`) usage; `animate`
  defaults to `true`.
- `useSidebar()` — hook; throws if used outside the provider.
- `Sidebar` — convenience wrapper that mounts `SidebarProvider`.
- `SidebarBody` — renders `DesktopSidebar` and `MobileSidebar`.
- `DesktopSidebar` — `motion.div`, `hidden md:flex`, width animates `68px ↔ 300px` on
  `onMouseEnter` / `onMouseLeave` (sets `open`). Standard Aceternity easing/transition.
- `MobileSidebar` — slide-in overlay panel driven by `AnimatePresence`, controlled by the
  shared `open` state. Does **not** render its own top bar (see Mobile behavior below).
- `SidebarLink` — `Link` + icon + label; label `width`/`opacity`/`translate` animate with
  `open` and `animate`. Accepts `link = { label, href, icon }` and optional `className`.

### 2. `src/components/dashboard/app-sidebar.tsx` — app composition (new, replaces `app-rail.tsx`)

Client component composing the primitive into the dashboard rail:

- **Top:** Veil logo. Collapsed shows the mark only; expanded shows mark + wordmark
  (light/dark variants, mirroring the current `AppRail` logo handling).
- **Nav, in exact order:** Player → Creator Studio → Merchant Portal → Admin Console.
  Admin Console renders only when `isAdmin` is true. Active item is highlighted via
  `usePathname()` + `workspaceForPath()`.
- **Bottom:** avatar button (Clerk image if present, initials fallback) with label
  "Settings", linking to `/settings`; active-highlighted when on `/settings`.

Props: `{ isAdmin: boolean; name: string | null; email: string | null; initials: string; avatarUrl: string | null }`.

### 3. Settings page (new)

- `src/app/(settings)/settings/layout.tsx` — wraps children in `WorkspaceShell`.
- `src/app/(settings)/settings/page.tsx` — server component; reads `currentUser()` (Clerk)
  and `getCurrentUser()` (roles). Sections:
  - **Account information** card: avatar, name, email, role badges.
  - **Preferences** card: `LanguageToggle` + `ThemeToggle` (relocated from the top bar).
  - **Sign out** — a small client component (`SignOutButton`) using Clerk `signOut({ redirectUrl: "/" })`.

Uses the existing dashboard widgets (`PageHead`, card styling) for visual consistency.

### 4. `src/components/dashboard/app-topbar.tsx` — trim (modify)

- Remove: search input, `LanguageToggle`, `ThemeToggle`, `Avatar`, sign-out button.
- Keep: workspace name (special-cased to "Settings" when pathname starts with `/settings`)
  and the notification bell.
- Add: a `md:hidden` hamburger button that calls `useSidebar().setOpen(true)` to open the
  mobile overlay.

### 5. Shell + workspaces wiring (modify)

- `src/components/dashboard/workspace-shell.tsx`:
  - Wrap the shell in `SidebarProvider`.
  - Render `AppSidebar` instead of `AppRail`, passing `isAdmin`, `name`, `email`,
    `initials`, `avatarUrl` (derived from `clerk.imageUrl`).
- `src/components/dashboard/workspaces.ts`:
  - Reorder `WORKSPACES` so **Player is first**, then Creator Studio, Merchant Portal,
    Admin. `accessibleWorkspaceKeys` is retained (still used for admin gating); the three
    core items are always shown by `AppSidebar` regardless.
- Delete `src/components/dashboard/app-rail.tsx` once no longer imported.

## Mobile behavior

The dashboard already has its own `AppTopbar`, so the Aceternity mobile header is not used
(it would stack a second top bar). Instead, `AppTopbar` renders a `md:hidden` hamburger
that toggles the shared `open` state; `MobileSidebar` renders only the slide-in overlay
panel (with a close control) driven by that state. `DesktopSidebar` is `hidden md:flex`.

## Data flow

`WorkspaceShell` (server) reads `getCurrentUser()` + `currentUser()` → derives
`isAdmin`, `name`, `email`, `initials`, `avatarUrl` → passes them to `AppSidebar` (client).
The Settings page independently re-reads the same sources server-side for the account card.
Toggles and sign-out remain client components.

## Testing

- Existing `tests/unit/roles.test.ts` must still pass after the `WORKSPACES` reorder
  (assert `accessibleWorkspaceKeys` semantics unchanged; order in the array does not affect
  set membership).
- Manual/visual: hover-expand on desktop, mobile overlay open/close, active highlighting
  across `/account`, `/studio`, `/merchant`, `/admin`, `/settings`, and language/theme/logout
  working from the Settings page.

## Out of scope

- Notification bell behavior (kept as-is, decorative).
- Any change to role-granting logic in `RoleGate` / `roles-actions`.
- Search functionality (removed from the top bar; not relocated).
