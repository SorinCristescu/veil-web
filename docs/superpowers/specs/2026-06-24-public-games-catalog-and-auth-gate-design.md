# Veil — Public Games Catalog + Action-Level Auth Gate — Design Spec

| | |
| --- | --- |
| **Component** | Public games catalog + game detail + auth-gated purchase entry point (`veil-web`) |
| **Status** | Approved design — ready for implementation planning |
| **Date** | 2026-06-24 |
| **Scope** | Project A only (see decomposition below) |

---

## 1. Overview

Today `veil-web` is the authoring-and-governance plane: everything behind it (`/studio`,
`/admin`, `/account`, `/merchant`) is auth-gated, and the only public page is the marketing
landing at `/`. There is **no public way to browse the games that creators publish.**

This project adds a **public storefront for games** — a catalog and per-game detail pages
that anyone can read without an account — and gates identity at the moment a user acts on a
game (the main call-to-action), redirecting unauthenticated users to sign-in and returning
them afterward.

This is the standard **"public storefront, gated checkout"** model: discovery is open (good
for SEO, sharing, and conversion), and sign-in is only required when the user commits to a
game.

### Why this is safe to build now

- **Games are already fully modeled** (`games`, `gameVersions`, `steps`, `gamePricing`,
  `bundles`) and have a `published` status. Published games can be shown publicly today.
- **The redirect-and-return gate already exists.** Clerk middleware redirects protected
  routes to `/sign-in?redirect_url=…`, and the sign-in form already honors `redirect_url`
  (`src/components/auth/sign-in-form.tsx:29`). We reuse this rather than write new redirect
  logic.

---

## 2. Scope & decomposition

The original request spanned three subsystems; two do not exist in the backend yet. This spec
is **Project A only**:

- **Project A (this spec):** Public games catalog + game detail + the action-level auth gate.
  Real payment is a clearly-marked placeholder.
- **Project B (later, separate spec):** Competitions subsystem — data model, authoring,
  moderation, then public pages. Competitions currently exist only as marketing copy.
- **Project C (later, separate spec):** Payments & entitlements — Stripe checkout, orders,
  ownership records, webhooks. This is what the gate eventually leads into.

**Goals**

- Let anyone browse published games (catalog + detail) without an account.
- Never expose puzzle solutions (step narratives, answers, hints) on public pages.
- Gate the main CTA: clicking it requires sign-in; signed-out users are redirected to
  sign-in and returned to a placeholder checkout afterward.
- Match the existing `.veil-landing` visual aesthetic.

**Non-goals**

- Competitions (Project B).
- Real payments / Stripe / entitlements / "my library" / ownership checks (Project C).
- Bundle storefront pages (only individual games in this slice).
- Editing the authoring/`read.ts` owner-scoped queries (we add a separate public read module).

---

## 3. Decisions (locked during brainstorming)

1. **CTA always gates.** Every game's main CTA requires sign-in regardless of price, then
   lands on the placeholder checkout. (Chosen over price-driven gating for simplicity.)
2. **Public detail shows marketing fields + a non-spoiler step count only.** Never step
   narratives, answers, or hints.
3. **Catalog is a flat card grid with a city label per card + a city filter.**
4. **Full `.veil-landing` aesthetic** (dark/gold serif design system) for the new pages.
5. **Gate via existing middleware** — make `/checkout` protected; reuse the existing
   `redirect_url` sign-in flow. No custom redirect code.

---

## 4. Routes

A new `(catalog)` route group with a marketing-chrome layout. Route groups do **not** change
URLs, so `/checkout` still matches the middleware matcher.

| Path | Access | Rendering | Purpose |
|---|---|---|---|
| `/games` | Public | Server component (reads `?city` search param) | Catalog: flat card grid + city filter |
| `/games/[id]` | Public | Server component + `generateMetadata` | Game detail (marketing fields + step count) + main CTA |
| `/checkout/[gameId]` | **Protected** (middleware) | Server component (`auth()` guaranteed) | Placeholder "payment coming soon" + order summary |

**Layout** — `src/app/(catalog)/layout.tsx`: renders `SiteHeader`, wraps children in a
`.veil-landing` container, renders `SiteFooter`. No seam-intro (that is landing-only). This
gives all three pages the landing look without each page re-composing chrome.

---

## 5. Data layer — new `src/server/catalog/read.ts`

Kept separate from `src/server/authoring/read.ts` (which is owner/admin-scoped) because these
are **public, unauthenticated** reads with a different trust model. All functions filter to
`status = 'published'`.

```ts
// Card data for the catalog grid.
listPublishedGames(opts?: { cityId?: string }): Promise<GameCard[]>

// Full detail for one published game; throws NotFoundError if missing/unpublished.
getPublishedGame(id: string): Promise<PublicGameDetail>

// Cities that have at least one published game — powers the filter.
listCitiesWithPublishedGames(): Promise<Array<{ id: string; name: string }>>
```

**`GameCard`** = `{ id, title, synopsis (nullable), cityId, cityName, difficulty,
durationMinutes, usesAr, price: { cents, currency } | null, stepCount }`.

**`PublicGameDetail`** = `GameCard` plus `theme`, `safetyNotes`, `accessibilityNotes`,
`languageTags`.

**Hard rule (enforced + tested):** these queries select only marketing columns from `games`,
the city name, the `gamePricing` row, and `count(steps)` for the game's `currentVersionId`.
They **never** select `steps.narrative`, `steps.answerSpec`, or any `stepHints` row. There is
no code path from a public page to a spoiler field.

- **Price:** read from `gamePricing` (one row per game, may be absent → `null` = free).
- **Step count:** `count(steps)` where `versionId = games.currentVersionId`. If
  `currentVersionId` is null, count is `0`.

---

## 6. The gate & CTA

1. **Proxy** (`src/proxy.ts`, Next 16's renamed middleware convention): add `"/checkout(.*)"`
   to the `isProtected` matcher.
2. **CTA** on `/games/[id]`: a plain link to `/checkout/[gameId]`. No client-side auth check —
   the middleware is the boundary.
3. **Signed-out flow:** middleware `auth.protect()` → redirect to
   `/sign-in?redirect_url=/checkout/<id>` → sign-in form reads `redirect_url` → after success
   `router.push(redirectTo)` lands the user on the checkout page. (All existing behavior.)
4. **`/checkout/[gameId]`** server component: `auth()` is guaranteed by middleware. Loads the
   published game via `getPublishedGame`. Shows a placeholder panel — "Payment coming soon"
   (Project C) — with an order summary (title, price). Copy branches on price: paid →
   "Payment coming soon"; free → "Get the app to start playing". A "back to game" link.
   Missing/unpublished game → `notFound()`.

**CTA label** (always links to checkout): paid game → `Buy €X.XX`; free game → `Play`.

---

## 7. Components & styling

- `src/components/catalog/catalog.css` — new classes scoped under `.veil-landing`, reusing its
  tokens (`--relic`, `--surface`, `--l-border`, `.wrap`, `.btn`, card patterns). Imported by
  the `(catalog)` layout.
- `src/components/catalog/game-card.tsx` — server component; renders one `GameCard` as a link
  to `/games/[id]` with city label, difficulty/duration/AR meta, and price badge.
- `src/components/catalog/city-filter.tsx` — **client** component; updates the `?city` search
  param via `useRouter`/`useSearchParams` (chips or a select). The page re-reads on navigation.
- `src/components/catalog/price-badge.tsx` — formats `{ cents, currency }` (e.g. `€12.00`) or
  renders "Free".

**i18n:** static chrome and labels are bilingual via `useT` (`{ en, ro }`); author-written
content (title, synopsis, notes) is rendered as stored.

---

## 8. Error handling & SEO

- Missing or unpublished game on `/games/[id]` or `/checkout/[gameId]` → `notFound()` (404).
- Invalid/unknown `?city` value → empty grid with an empty-state message, **not** an error.
- `generateMetadata` on the detail page (title + synopsis for description) for indexing and
  link previews; static `metadata` on `/games`.
- Empty catalog (no published games) → friendly empty state.

---

## 9. Testing

**Unit (existing DB test harness, run serially):** `src/server/catalog/read.test.ts`
- `listPublishedGames` returns only `published` games (seed draft/in_review/published, assert
  only published appear).
- City filter narrows correctly; unknown city → empty.
- `stepCount` matches the published version's step count.
- Returned objects contain **no** `narrative`/`answerSpec`/`hints` keys (spoiler-leak guard).
- `getPublishedGame` throws `NotFoundError` for a draft/unknown id.

**E2E (Playwright — extend `tests/e2e/auth-gating.spec.ts` or new `catalog.spec.ts`):**
- `/games` renders the catalog heading and at least one published card (seeded).
- `/games/[id]` renders for a published game; a random UUID → 404.
- Signed-out visit to `/checkout/<id>` redirects away from `/checkout` to the sign-in flow
  (mirrors the existing protected-route assertions).

---

## 10. Files created / modified

**Modified**
- `src/proxy.ts` (Next 16's renamed middleware file) — add `"/checkout(.*)"` to `isProtected`.

**Created**
- `src/server/catalog/read.ts` — public read functions.
- `src/app/(catalog)/layout.tsx` — marketing-chrome layout for the group.
- `src/app/(catalog)/games/page.tsx` — catalog list (+ city filter via search params).
- `src/app/(catalog)/games/[id]/page.tsx` — detail + CTA + `generateMetadata`.
- `src/app/(catalog)/checkout/[gameId]/page.tsx` — protected placeholder checkout.
- `src/components/catalog/catalog.css`
- `src/components/catalog/game-card.tsx`
- `src/components/catalog/city-filter.tsx`
- `src/components/catalog/price-badge.tsx`
- `src/server/catalog/read.test.ts` — unit tests.
- E2E additions in `tests/e2e/`.

---

## 11. Open questions / future hooks

- **Free games landing on a "checkout" page** is a known oddity of the "always gate" choice;
  copy branches to soften it. When Project C lands, free games may bypass checkout entirely.
- The placeholder checkout is the seam where Project C (Stripe + entitlements) plugs in: it
  already has authenticated context and the resolved game/price.
- Bundles exist in the schema but are out of scope here; a future bundle storefront can reuse
  `src/server/catalog/read.ts`.
