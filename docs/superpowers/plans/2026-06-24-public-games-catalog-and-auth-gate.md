# Public Games Catalog + Auth Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add public, unauthenticated browse pages for published games (catalog + detail) and gate the main call-to-action so clicking it sends signed-out users to sign-in and returns them to a placeholder checkout.

**Architecture:** Server components fetch data (and run `auth()`/`generateMetadata`); localized UI is rendered by thin client presentational components using `useT` (language lives in client state only — no server localization). The purchase gate reuses the existing Clerk proxy + `redirect_url` sign-in flow by making `/checkout` a protected route — no custom redirect code. A new public read module (`src/server/catalog/read.ts`) exposes only marketing fields + a step count, never puzzle solutions.

**Tech Stack:** Next.js 16 (App Router), React server + client components, Clerk 6, Drizzle ORM + Postgres, Vitest (integration), Playwright (e2e), the existing `.veil-landing` CSS design system.

## Global Constraints

- **Next 16 proxy convention:** the middleware file is `src/proxy.ts` (renamed from `middleware.ts`). Never recreate `middleware.ts`.
- **No spoiler leakage:** public read functions select only marketing columns + `count(steps)`. They must NEVER select `steps.narrative`, `steps.answerSpec`, or any `step_hints` row.
- **Bilingual chrome:** all static UI labels are `{ en, ro }` rendered via `useT()` inside client components. Author-written content (title, synopsis, notes) is rendered verbatim as stored.
- **Server/client split:** data access (Drizzle `db`), `auth()`, and `generateMetadata` happen only in server components. Anything calling `useT`/hooks is a `"use client"` component receiving plain-object props.
- **Visual system:** reuse the `.veil-landing` design tokens and classes (`--relic`, `--surface`, `--l-border`, `--helper`, `--l-heading`, `--rad`, `--rad-pill`, `--grotesk`, `.wrap`, `.btn`, `.btn-primary`). No new color values.
- **Published-only:** every public query filters `games.status = 'published'`.
- **Versions:** Next 16.2.9, Clerk 6.39.5, drizzle-orm 0.45.x. In Next 16, route `params` and `searchParams` are Promises and must be `await`ed.
- **Tests:** integration/unit via `npx vitest run <file>` (DB-backed, serial); e2e via `npm run test:e2e` (Playwright auto-starts `npm run dev` on :3000).
- **Out of scope:** competitions, real payments/Stripe/entitlements, bundle pages, "my library".

---

## File Structure

**Create**
- `src/lib/catalog.ts` — shared, server-safe types (`GamePrice`, `GameCard`, `PublicGameDetail`) + `formatPrice()`. Imported by both server reads and client components (types are erased; `formatPrice` is pure).
- `src/server/catalog/read.ts` — public read functions (Drizzle). Server-only.
- `tests/integration/catalog/read.test.ts` — integration tests for the read layer.
- `src/app/(catalog)/layout.tsx` — marketing-chrome layout (SiteHeader + `.veil-landing` wrapper + SiteFooter).
- `src/app/(catalog)/games/page.tsx` — catalog list (server).
- `src/app/(catalog)/games/[id]/page.tsx` — game detail (server) + `generateMetadata`.
- `src/app/(catalog)/checkout/[gameId]/page.tsx` — protected placeholder checkout (server).
- `src/components/catalog/catalog.css` — styles scoped under `.veil-landing`.
- `src/components/catalog/price-badge.tsx` — client; formats price or "Free".
- `src/components/catalog/game-card.tsx` — client; one catalog card.
- `src/components/catalog/city-filter.tsx` — client; city chips that set `?city`.
- `src/components/catalog/catalog-view.tsx` — client; heading + filter + grid + empty state.
- `src/components/catalog/game-detail-view.tsx` — client; detail fields + CTA.
- `src/components/catalog/checkout-placeholder.tsx` — client; placeholder panel.
- `tests/e2e/catalog.spec.ts` — e2e for catalog/detail/checkout.

**Modify**
- `src/proxy.ts` — add `"/checkout(.*)"` to `isProtected`.
- `src/components/marketing/site-header.tsx` — add a `Games` nav link.

---

## Task 1: Public catalog read layer

**Files:**
- Create: `src/lib/catalog.ts`
- Create: `src/server/catalog/read.ts`
- Test: `tests/integration/catalog/read.test.ts`

**Interfaces:**
- Consumes: `db` from `@/server/db/client`; `games, gameVersions, steps, cities, gamePricing` from `@/server/db/schema`; `eq, and, asc, count, inArray` from `drizzle-orm`.
- Produces:
  - `GamePrice = { cents: number; currency: string }`
  - `GameCard = { id: string; title: string; synopsis: string | null; cityId: string; cityName: string | null; difficulty: string | null; durationMinutes: number | null; usesAr: boolean; price: GamePrice | null; stepCount: number }`
  - `PublicGameDetail = GameCard & { theme: string | null; safetyNotes: string | null; accessibilityNotes: string | null; languageTags: string[] }`
  - `formatPrice(price: GamePrice): string`
  - `listPublishedGames(opts?: { cityId?: string }): Promise<GameCard[]>`
  - `getPublishedGame(id: string): Promise<PublicGameDetail | null>` (returns `null` when missing or not published)
  - `listCitiesWithPublishedGames(): Promise<Array<{ id: string; name: string }>>`

- [ ] **Step 1: Create the shared types + price formatter**

Create `src/lib/catalog.ts`:

```ts
// Server-safe shared types for the public games catalog. No server imports here,
// so both server reads and client components can use it (types are erased; the
// formatter is pure).

export interface GamePrice {
  cents: number;
  currency: string;
}

export interface GameCard {
  id: string;
  title: string;
  synopsis: string | null;
  cityId: string;
  cityName: string | null;
  difficulty: string | null;
  durationMinutes: number | null;
  usesAr: boolean;
  price: GamePrice | null;
  stepCount: number;
}

export interface PublicGameDetail extends GameCard {
  theme: string | null;
  safetyNotes: string | null;
  accessibilityNotes: string | null;
  languageTags: string[];
}

/** Format a price as a localized currency string, e.g. "€12.00". */
export function formatPrice(price: GamePrice): string {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: price.currency }).format(
    price.cents / 100,
  );
}
```

- [ ] **Step 2: Write the failing integration test**

Create `tests/integration/catalog/read.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, games } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { addStep } from "@/server/authoring/steps";
import { setPricing } from "@/server/authoring/pricing";
import {
  listPublishedGames,
  getPublishedGame,
  listCitiesWithPublishedGames,
} from "@/server/catalog/read";

const CREATOR = "user_creator_catalog";
let cityId: string;
let cityName: string;

async function publish(gameId: string) {
  await db.update(games).set({ status: "published" }).where(eq(games.id, gameId));
}

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  cityName = `Cluj ${Date.now()}`;
  const [city] = await db.insert(cities).values({ name: cityName, country: "RO" }).returning({ id: cities.id });
  cityId = city.id;
});

describe("listPublishedGames", () => {
  it("returns only published games, with city, price and step count", async () => {
    // a published, priced game with two steps
    const paid = await createGame({ creatorClerkId: CREATOR, cityId, title: "Published Paid" });
    await addStep(paid.gameId, CREATOR, { answerSpec: { type: "photo" } });
    await addStep(paid.gameId, CREATOR, { answerSpec: { type: "photo" } });
    await setPricing(paid.gameId, CREATOR, { priceCents: 1500, currency: "EUR" });
    await publish(paid.gameId);

    // a draft game that must NOT appear
    const draft = await createGame({ creatorClerkId: CREATOR, cityId, title: "Still Draft" });

    const rows = await listPublishedGames();
    const ids = rows.map((r) => r.id);
    expect(ids).toContain(paid.gameId);
    expect(ids).not.toContain(draft.gameId);

    const card = rows.find((r) => r.id === paid.gameId)!;
    expect(card.title).toBe("Published Paid");
    expect(card.cityName).toBe(cityName);
    expect(card.price).toEqual({ cents: 1500, currency: "EUR" });
    expect(card.stepCount).toBe(2);
    // spoiler guard: no step content keys on the card
    expect(card).not.toHaveProperty("narrative");
    expect(card).not.toHaveProperty("answerSpec");
    expect(card).not.toHaveProperty("hints");
    expect(card).not.toHaveProperty("steps");
  });

  it("treats a published game with no pricing row as free (price null)", async () => {
    const free = await createGame({ creatorClerkId: CREATOR, cityId, title: "Published Free" });
    await addStep(free.gameId, CREATOR, { answerSpec: { type: "photo" } });
    await publish(free.gameId);

    const rows = await listPublishedGames();
    const card = rows.find((r) => r.id === free.gameId)!;
    expect(card.price).toBeNull();
    expect(card.stepCount).toBe(1);
  });

  it("filters by city; unknown city yields an empty list", async () => {
    const [other] = await db
      .insert(cities)
      .values({ name: `Iasi ${Date.now()}`, country: "RO" })
      .returning({ id: cities.id });
    const g = await createGame({ creatorClerkId: CREATOR, cityId: other.id, title: "Other City" });
    await publish(g.gameId);

    const inOther = await listPublishedGames({ cityId: other.id });
    expect(inOther.map((r) => r.id)).toContain(g.gameId);
    expect(inOther.every((r) => r.cityId === other.id)).toBe(true);

    const none = await listPublishedGames({ cityId: "00000000-0000-0000-0000-000000000000" });
    expect(none).toHaveLength(0);
  });
});

describe("getPublishedGame", () => {
  it("returns full marketing detail for a published game", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "Detail Me" });
    await addStep(g.gameId, CREATOR, { answerSpec: { type: "photo" } });
    await publish(g.gameId);

    const detail = await getPublishedGame(g.gameId);
    expect(detail).not.toBeNull();
    expect(detail!.title).toBe("Detail Me");
    expect(detail!.cityName).toBe(cityName);
    expect(detail!.stepCount).toBe(1);
    expect(detail!.languageTags).toEqual(["en"]);
    expect(detail).not.toHaveProperty("steps");
  });

  it("returns null for a draft (unpublished) game", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "Hidden" });
    expect(await getPublishedGame(g.gameId)).toBeNull();
  });

  it("returns null for an unknown id", async () => {
    expect(await getPublishedGame("00000000-0000-0000-0000-000000000000")).toBeNull();
  });
});

describe("listCitiesWithPublishedGames", () => {
  it("returns cities that have at least one published game", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "City Lister" });
    await publish(g.gameId);
    const list = await listCitiesWithPublishedGames();
    expect(list.find((c) => c.id === cityId)?.name).toBe(cityName);
  });
});
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `npx vitest run tests/integration/catalog/read.test.ts`
Expected: FAIL — cannot resolve `@/server/catalog/read` (module not found).

- [ ] **Step 4: Implement the read layer**

Create `src/server/catalog/read.ts`:

```ts
import { eq, and, asc, count, inArray } from "drizzle-orm";
import { db } from "@/server/db/client";
import { games, steps, cities, gamePricing } from "@/server/db/schema";
import type { GameCard, PublicGameDetail } from "@/lib/catalog";

/** Map a 0/positive step count for each currentVersionId in one grouped query. */
async function stepCountsByVersion(versionIds: Array<string | null>): Promise<Map<string, number>> {
  const ids = versionIds.filter((v): v is string => v !== null);
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ versionId: steps.versionId, n: count() })
    .from(steps)
    .where(inArray(steps.versionId, ids))
    .groupBy(steps.versionId);
  return new Map(rows.map((r) => [r.versionId, Number(r.n)]));
}

export async function listPublishedGames(opts?: { cityId?: string }): Promise<GameCard[]> {
  const where = opts?.cityId
    ? and(eq(games.status, "published"), eq(games.cityId, opts.cityId))
    : eq(games.status, "published");

  const rows = await db
    .select({
      id: games.id,
      title: games.title,
      synopsis: games.synopsis,
      cityId: games.cityId,
      cityName: cities.name,
      difficulty: games.difficulty,
      durationMinutes: games.durationMinutes,
      usesAr: games.usesAr,
      currentVersionId: games.currentVersionId,
      priceCents: gamePricing.priceCents,
      currency: gamePricing.currency,
      createdAt: games.createdAt,
    })
    .from(games)
    .leftJoin(cities, eq(games.cityId, cities.id))
    .leftJoin(gamePricing, eq(gamePricing.gameId, games.id))
    .where(where)
    .orderBy(asc(games.createdAt));

  const counts = await stepCountsByVersion(rows.map((r) => r.currentVersionId));

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    synopsis: r.synopsis,
    cityId: r.cityId,
    cityName: r.cityName,
    difficulty: r.difficulty,
    durationMinutes: r.durationMinutes,
    usesAr: r.usesAr,
    price: r.priceCents !== null ? { cents: r.priceCents, currency: r.currency ?? "EUR" } : null,
    stepCount: r.currentVersionId ? counts.get(r.currentVersionId) ?? 0 : 0,
  }));
}

export async function getPublishedGame(id: string): Promise<PublicGameDetail | null> {
  const [r] = await db
    .select({
      id: games.id,
      title: games.title,
      synopsis: games.synopsis,
      theme: games.theme,
      cityId: games.cityId,
      cityName: cities.name,
      difficulty: games.difficulty,
      durationMinutes: games.durationMinutes,
      usesAr: games.usesAr,
      safetyNotes: games.safetyNotes,
      accessibilityNotes: games.accessibilityNotes,
      languageTags: games.languageTags,
      currentVersionId: games.currentVersionId,
      priceCents: gamePricing.priceCents,
      currency: gamePricing.currency,
    })
    .from(games)
    .leftJoin(cities, eq(games.cityId, cities.id))
    .leftJoin(gamePricing, eq(gamePricing.gameId, games.id))
    .where(and(eq(games.id, id), eq(games.status, "published")));

  if (!r) return null;

  const counts = await stepCountsByVersion([r.currentVersionId]);

  return {
    id: r.id,
    title: r.title,
    synopsis: r.synopsis,
    theme: r.theme,
    cityId: r.cityId,
    cityName: r.cityName,
    difficulty: r.difficulty,
    durationMinutes: r.durationMinutes,
    usesAr: r.usesAr,
    safetyNotes: r.safetyNotes,
    accessibilityNotes: r.accessibilityNotes,
    languageTags: r.languageTags,
    price: r.priceCents !== null ? { cents: r.priceCents, currency: r.currency ?? "EUR" } : null,
    stepCount: r.currentVersionId ? counts.get(r.currentVersionId) ?? 0 : 0,
  };
}

export async function listCitiesWithPublishedGames(): Promise<Array<{ id: string; name: string }>> {
  return db
    .selectDistinct({ id: cities.id, name: cities.name })
    .from(cities)
    .innerJoin(games, eq(games.cityId, cities.id))
    .where(eq(games.status, "published"))
    .orderBy(asc(cities.name));
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run tests/integration/catalog/read.test.ts`
Expected: PASS (all cases). Requires a reachable Postgres (`DATABASE_URL`), same as the other integration tests.

- [ ] **Step 6: Commit**

```bash
git add src/lib/catalog.ts src/server/catalog/read.ts tests/integration/catalog/read.test.ts
git commit -m "feat(catalog): public read layer for published games (no spoiler fields)"
```

---

## Task 2: Protect the /checkout route

**Files:**
- Modify: `src/proxy.ts`
- Test: `tests/e2e/auth-gating.spec.ts`

**Interfaces:**
- Consumes: existing `clerkMiddleware` / `createRouteMatcher` setup in `src/proxy.ts`.
- Produces: `/checkout/*` is an authenticated route — signed-out requests redirect to `/sign-in?redirect_url=…`.

- [ ] **Step 1: Add the failing e2e test**

Append to `tests/e2e/auth-gating.spec.ts`:

```ts
test("checkout route redirects to sign-in when signed out", async ({ page }) => {
  await page.goto("/checkout/00000000-0000-0000-0000-000000000000");
  // Clerk redirects unauthenticated users away from the protected checkout route.
  await expect(page).not.toHaveURL(/\/checkout\//);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm run test:e2e -- tests/e2e/auth-gating.spec.ts -g "checkout route redirects"`
Expected: FAIL — `/checkout/*` is not yet protected, so the page is reachable and the URL still matches `/checkout/`.

- [ ] **Step 3: Protect /checkout in the proxy**

Edit `src/proxy.ts` — add `"/checkout(.*)"` to the matcher list:

```ts
const isProtected = createRouteMatcher([
  "/studio(.*)",
  "/admin(.*)",
  "/account(.*)",
  "/merchant(.*)",
  "/settings(.*)",
  "/checkout(.*)",
]);
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm run test:e2e -- tests/e2e/auth-gating.spec.ts -g "checkout route redirects"`
Expected: PASS — the proxy redirects to the sign-in flow, so the URL no longer matches `/checkout/`.

- [ ] **Step 5: Commit**

```bash
git add src/proxy.ts tests/e2e/auth-gating.spec.ts
git commit -m "feat(gate): protect /checkout so signed-out users are sent to sign-in"
```

---

## Task 3: Catalog list page + presentational components

**Files:**
- Create: `src/app/(catalog)/layout.tsx`
- Create: `src/app/(catalog)/games/page.tsx`
- Create: `src/components/catalog/catalog.css`
- Create: `src/components/catalog/price-badge.tsx`
- Create: `src/components/catalog/game-card.tsx`
- Create: `src/components/catalog/city-filter.tsx`
- Create: `src/components/catalog/catalog-view.tsx`
- Modify: `src/components/marketing/site-header.tsx`
- Test: `tests/e2e/catalog.spec.ts`

**Interfaces:**
- Consumes: `listPublishedGames`, `listCitiesWithPublishedGames` (Task 1); `GameCard`, `GamePrice`, `formatPrice` from `@/lib/catalog`; `useT` from `@/components/language-provider`; `SiteHeader`, `SiteFooter` from marketing.
- Produces: route `/games` (optionally `?city=<id>`), and the client components `PriceBadge`, `GameCard`, `CityFilter`, `CatalogView`.

- [ ] **Step 1: Add the catalog stylesheet**

Create `src/components/catalog/catalog.css`:

```css
/* Public catalog — reuses .veil-landing tokens. Scoped under .veil-landing. */
.veil-landing.cat-page {
  min-height: 100vh;
  padding-top: 4.8rem; /* clear the fixed SiteHeader (h-[4.8rem]) */
}
.veil-landing .cat-head {
  padding: clamp(40px, 7vh, 88px) 0 8px;
}
.veil-landing .cat-head h1 {
  font-size: clamp(2rem, 5vw, 3.4rem);
  letter-spacing: -0.01em;
}
.veil-landing .cat-head p {
  color: var(--helper);
  font-size: 1.1rem;
  margin-top: 12px;
}
.veil-landing .cat-filter {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin: 28px 0 4px;
}
.veil-landing .cat-chip {
  font-family: var(--grotesk);
  font-size: 0.82rem;
  font-weight: 600;
  padding: 8px 14px;
  border-radius: var(--rad-pill);
  border: 1px solid var(--border-strong);
  color: var(--l-fg);
  transition: color 0.2s ease, border-color 0.2s ease, background 0.2s ease;
}
.veil-landing .cat-chip:hover {
  color: var(--l-primary);
  border-color: var(--l-primary);
}
.veil-landing .cat-chip.on {
  background: var(--l-primary);
  color: var(--l-primary-fg);
  border-color: var(--l-primary);
}
.veil-landing .cat-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 24px;
  padding: 24px 0 88px;
}
.veil-landing .cat-card {
  display: flex;
  flex-direction: column;
  gap: 12px;
  border: 1px solid var(--l-border);
  border-radius: var(--rad);
  background: var(--surface);
  padding: 24px;
  box-shadow: var(--card-shadow);
  transition: transform 0.15s ease, border-color 0.2s ease;
}
.veil-landing .cat-card:hover {
  transform: translateY(-3px);
  border-color: var(--border-strong);
}
.veil-landing .cat-card h3 {
  font-size: 1.3rem;
}
.veil-landing .cat-city {
  font-family: var(--grotesk);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--l-primary);
}
:where(html.light) .veil-landing .cat-city {
  color: var(--onyx);
}
.veil-landing .cat-card p {
  color: var(--helper);
  font-size: 0.95rem;
  flex: 1;
}
.veil-landing .cat-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-family: var(--grotesk);
  font-size: 0.76rem;
  color: var(--helper);
}
.veil-landing .cat-cardfoot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 4px;
}
.veil-landing .cat-price {
  font-family: var(--grotesk);
  font-weight: 700;
  color: var(--l-heading);
}
.veil-landing .cat-empty {
  padding: 64px 0;
  color: var(--helper);
  text-align: center;
}
@media (max-width: 900px) {
  .veil-landing .cat-grid {
    grid-template-columns: 1fr 1fr;
  }
}
@media (max-width: 560px) {
  .veil-landing .cat-grid {
    grid-template-columns: 1fr;
  }
}

/* detail */
.veil-landing .cat-detail {
  padding: clamp(40px, 7vh, 88px) 0 88px;
  max-width: 820px;
}
.veil-landing .cat-detail h1 {
  font-size: clamp(2.2rem, 6vw, 3.6rem);
  letter-spacing: -0.01em;
  margin-top: 10px;
}
.veil-landing .cat-synopsis {
  color: var(--helper);
  font-size: 1.15rem;
  margin-top: 16px;
  line-height: 1.6;
}
.veil-landing .cat-detail .cat-meta {
  margin-top: 24px;
  font-size: 0.85rem;
}
.veil-landing .cat-notes {
  margin-top: 28px;
  display: grid;
  gap: 16px;
}
.veil-landing .cat-note h4 {
  font-family: var(--grotesk);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  text-transform: uppercase;
  color: var(--helper);
  margin: 0 0 6px;
}
.veil-landing .cat-note p {
  margin: 0;
  color: var(--l-fg);
}
.veil-landing .cat-cta {
  margin-top: 36px;
  display: flex;
  align-items: center;
  gap: 20px;
  flex-wrap: wrap;
}

/* checkout placeholder */
.veil-landing .cat-checkout {
  padding: clamp(56px, 10vh, 120px) 0;
  max-width: 560px;
}
.veil-landing .cat-panel {
  border: 1px solid var(--l-border);
  border-radius: var(--rad);
  background: var(--surface);
  padding: 40px;
  box-shadow: var(--card-shadow);
  text-align: center;
}
.veil-landing .cat-panel h1 {
  font-size: clamp(1.8rem, 4vw, 2.6rem);
}
.veil-landing .cat-panel p {
  color: var(--helper);
  margin-top: 12px;
}
.veil-landing .cat-summary {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  border-top: 1px solid var(--l-border);
  margin-top: 28px;
  padding-top: 16px;
  font-family: var(--grotesk);
}
.veil-landing .cat-summary .v {
  font-weight: 700;
  color: var(--l-heading);
}
.veil-landing .cat-back {
  display: inline-block;
  margin-top: 24px;
  font-family: var(--grotesk);
  font-size: 0.9rem;
  color: var(--helper);
}
.veil-landing .cat-back:hover {
  color: var(--l-primary);
}
```

- [ ] **Step 2: Add the PriceBadge client component**

Create `src/components/catalog/price-badge.tsx`:

```tsx
"use client";

import { useT } from "@/components/language-provider";
import { formatPrice, type GamePrice } from "@/lib/catalog";

export function PriceBadge({ price }: { price: GamePrice | null }) {
  const t = useT();
  return <span className="cat-price">{price ? formatPrice(price) : t({ en: "Free", ro: "Gratuit" })}</span>;
}
```

- [ ] **Step 3: Add the GameCard client component**

Create `src/components/catalog/game-card.tsx`:

```tsx
"use client";

import Link from "next/link";
import { useT } from "@/components/language-provider";
import type { GameCard as GameCardData } from "@/lib/catalog";
import { PriceBadge } from "./price-badge";

export function GameCard({ game }: { game: GameCardData }) {
  const t = useT();
  return (
    <Link href={`/games/${game.id}`} className="cat-card">
      {game.cityName ? <span className="cat-city">{game.cityName}</span> : null}
      <h3>{game.title}</h3>
      {game.synopsis ? <p>{game.synopsis}</p> : <p />}
      <div className="cat-meta">
        {game.difficulty ? <span>{game.difficulty}</span> : null}
        {game.durationMinutes ? (
          <span>{t({ en: `${game.durationMinutes} min`, ro: `${game.durationMinutes} min` })}</span>
        ) : null}
        <span>{t({ en: `${game.stepCount} stops`, ro: `${game.stepCount} opriri` })}</span>
        {game.usesAr ? <span>{t({ en: "AR", ro: "AR" })}</span> : null}
      </div>
      <div className="cat-cardfoot">
        <PriceBadge price={game.price} />
      </div>
    </Link>
  );
}
```

- [ ] **Step 4: Add the CityFilter client component**

Create `src/components/catalog/city-filter.tsx`:

```tsx
"use client";

import Link from "next/link";
import { useT } from "@/components/language-provider";

type City = { id: string; name: string };

export function CityFilter({ cities, activeCityId }: { cities: City[]; activeCityId: string | null }) {
  const t = useT();
  if (cities.length === 0) return null;
  return (
    <div className="cat-filter">
      <Link href="/games" className={`cat-chip${activeCityId ? "" : " on"}`}>
        {t({ en: "All cities", ro: "Toate orașele" })}
      </Link>
      {cities.map((c) => (
        <Link
          key={c.id}
          href={`/games?city=${c.id}`}
          className={`cat-chip${activeCityId === c.id ? " on" : ""}`}
        >
          {c.name}
        </Link>
      ))}
    </div>
  );
}
```

- [ ] **Step 5: Add the CatalogView client component**

Create `src/components/catalog/catalog-view.tsx`:

```tsx
"use client";

import { useT } from "@/components/language-provider";
import type { GameCard as GameCardData } from "@/lib/catalog";
import { GameCard } from "./game-card";
import { CityFilter } from "./city-filter";

type City = { id: string; name: string };

export function CatalogView({
  games,
  cities,
  activeCityId,
}: {
  games: GameCardData[];
  cities: City[];
  activeCityId: string | null;
}) {
  const t = useT();
  return (
    <section className="wrap">
      <div className="cat-head">
        <h1>{t({ en: "Games", ro: "Jocuri" })}</h1>
        <p>
          {t({
            en: "Browse the city mysteries you can play right now.",
            ro: "Explorează misterele orașului pe care le poți juca acum.",
          })}
        </p>
      </div>
      <CityFilter cities={cities} activeCityId={activeCityId} />
      {games.length === 0 ? (
        <p className="cat-empty">
          {t({ en: "No games here yet — check back soon.", ro: "Niciun joc aici încă — revino curând." })}
        </p>
      ) : (
        <div className="cat-grid">
          {games.map((g) => (
            <GameCard key={g.id} game={g} />
          ))}
        </div>
      )}
    </section>
  );
}
```

- [ ] **Step 6: Add the (catalog) layout**

Create `src/app/(catalog)/layout.tsx`:

```tsx
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import "@/components/marketing/landing.css";
import "@/components/catalog/catalog.css";

export default function CatalogLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <SiteHeader />
      <div className="veil-landing cat-page">{children}</div>
      <SiteFooter />
    </>
  );
}
```

- [ ] **Step 7: Add the /games page (server)**

Create `src/app/(catalog)/games/page.tsx`:

```tsx
import type { Metadata } from "next";
import { listPublishedGames, listCitiesWithPublishedGames } from "@/server/catalog/read";
import { CatalogView } from "@/components/catalog/catalog-view";

export const metadata: Metadata = {
  title: "Games — Veil",
  description: "Browse the outdoor AR city games you can play right now.",
};

export default async function GamesPage({
  searchParams,
}: {
  searchParams: Promise<{ city?: string }>;
}) {
  const { city } = await searchParams;
  const [games, cities] = await Promise.all([
    listPublishedGames({ cityId: city }),
    listCitiesWithPublishedGames(),
  ]);
  return <CatalogView games={games} cities={cities} activeCityId={city ?? null} />;
}
```

- [ ] **Step 8: Add a "Games" link to the site header**

Edit `src/components/marketing/site-header.tsx` — add the Games link to `NAV_LINKS` (after Cities):

```ts
const NAV_LINKS = [
  { label: "Cities", href: "/cities" },
  { label: "Games", href: "/games" },
  { label: "How it plays", href: "/#how-it-plays" },
  { label: "Create", href: "/studio" },
  { label: "Competitions", href: "/competitions" },
];
```

- [ ] **Step 9: Add the e2e test for the catalog page**

Create `tests/e2e/catalog.spec.ts`:

```ts
import { test, expect } from "@playwright/test";

test("public games catalog renders without auth", async ({ page }) => {
  await page.goto("/games");
  await expect(page.getByRole("heading", { name: /^Games$/ })).toBeVisible();
});
```

- [ ] **Step 10: Run the e2e test to verify it passes**

Run: `npm run test:e2e -- tests/e2e/catalog.spec.ts -g "catalog renders"`
Expected: PASS — the `/games` heading renders for a signed-out visitor (works whether or not any games are seeded, because the heading is always present).

- [ ] **Step 11: Verify types compile**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: no errors.

- [ ] **Step 12: Commit**

```bash
git add src/app/"(catalog)"/layout.tsx src/app/"(catalog)"/games/page.tsx \
  src/components/catalog/catalog.css src/components/catalog/price-badge.tsx \
  src/components/catalog/game-card.tsx src/components/catalog/city-filter.tsx \
  src/components/catalog/catalog-view.tsx src/components/marketing/site-header.tsx \
  tests/e2e/catalog.spec.ts
git commit -m "feat(catalog): public /games list page with city filter (veil aesthetic)"
```

---

## Task 4: Game detail page + CTA

**Files:**
- Create: `src/app/(catalog)/games/[id]/page.tsx`
- Create: `src/components/catalog/game-detail-view.tsx`
- Test: `tests/e2e/catalog.spec.ts` (extend)

**Interfaces:**
- Consumes: `getPublishedGame` (Task 1); `PublicGameDetail`, `formatPrice` from `@/lib/catalog`; `useT`; `notFound` from `next/navigation`.
- Produces: route `/games/[id]` (404 when unpublished/unknown) with a CTA linking to `/checkout/[id]`; client component `GameDetailView`.

- [ ] **Step 1: Add the GameDetailView client component**

Create `src/components/catalog/game-detail-view.tsx`:

```tsx
"use client";

import Link from "next/link";
import { useT } from "@/components/language-provider";
import { formatPrice, type PublicGameDetail } from "@/lib/catalog";
import { PriceBadge } from "./price-badge";

export function GameDetailView({ game }: { game: PublicGameDetail }) {
  const t = useT();
  const ctaLabel = game.price
    ? t({ en: `Buy ${formatPrice(game.price)}`, ro: `Cumpără ${formatPrice(game.price)}` })
    : t({ en: "Play", ro: "Joacă" });

  return (
    <section className="wrap cat-detail">
      {game.cityName ? <span className="cat-city">{game.cityName}</span> : null}
      <h1>{game.title}</h1>
      {game.synopsis ? <p className="cat-synopsis">{game.synopsis}</p> : null}

      <div className="cat-meta">
        {game.difficulty ? <span>{game.difficulty}</span> : null}
        {game.theme ? <span>{game.theme}</span> : null}
        {game.durationMinutes ? <span>{`${game.durationMinutes} min`}</span> : null}
        <span>{t({ en: `${game.stepCount} stops`, ro: `${game.stepCount} opriri` })}</span>
        {game.usesAr ? <span>{t({ en: "Augmented reality", ro: "Realitate augmentată" })}</span> : null}
      </div>

      <div className="cat-notes">
        {game.safetyNotes ? (
          <div className="cat-note">
            <h4>{t({ en: "Safety", ro: "Siguranță" })}</h4>
            <p>{game.safetyNotes}</p>
          </div>
        ) : null}
        {game.accessibilityNotes ? (
          <div className="cat-note">
            <h4>{t({ en: "Accessibility", ro: "Accesibilitate" })}</h4>
            <p>{game.accessibilityNotes}</p>
          </div>
        ) : null}
      </div>

      <div className="cat-cta">
        <Link href={`/checkout/${game.id}`} className="btn btn-primary">
          {ctaLabel}
        </Link>
        <PriceBadge price={game.price} />
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Add the /games/[id] page (server) with metadata**

Create `src/app/(catalog)/games/[id]/page.tsx`:

```tsx
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublishedGame } from "@/server/catalog/read";
import { GameDetailView } from "@/components/catalog/game-detail-view";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const game = await getPublishedGame(id);
  if (!game) return { title: "Game not found — Veil" };
  return {
    title: `${game.title} — Veil`,
    description: game.synopsis ?? "An outdoor AR city game on Veil.",
  };
}

export default async function GameDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const game = await getPublishedGame(id);
  if (!game) notFound();
  return <GameDetailView game={game} />;
}
```

- [ ] **Step 3: Add the failing 404 e2e test**

Append to `tests/e2e/catalog.spec.ts`:

```ts
test("unknown game id returns 404", async ({ page }) => {
  const res = await page.goto("/games/00000000-0000-0000-0000-000000000000");
  expect(res?.status()).toBe(404);
});
```

- [ ] **Step 4: Run the e2e test to verify it passes**

Run: `npm run test:e2e -- tests/e2e/catalog.spec.ts -g "unknown game id"`
Expected: PASS — `getPublishedGame` returns `null`, the page calls `notFound()`, and Next responds with HTTP 404.

- [ ] **Step 5: Verify types compile**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/app/"(catalog)"/games/"[id]"/page.tsx \
  src/components/catalog/game-detail-view.tsx tests/e2e/catalog.spec.ts
git commit -m "feat(catalog): public game detail page with metadata and gated CTA"
```

---

## Task 5: Placeholder checkout page (the gate target)

**Files:**
- Create: `src/app/(catalog)/checkout/[gameId]/page.tsx`
- Create: `src/components/catalog/checkout-placeholder.tsx`

**Interfaces:**
- Consumes: `getPublishedGame` (Task 1); `GamePrice`, `formatPrice` from `@/lib/catalog`; `useT`; `notFound` from `next/navigation`. Route protection comes from Task 2 (the proxy), which guarantees an authenticated user reaches this page.
- Produces: route `/checkout/[gameId]` rendering a placeholder for the (future) payment flow.

- [ ] **Step 1: Add the CheckoutPlaceholder client component**

Create `src/components/catalog/checkout-placeholder.tsx`:

```tsx
"use client";

import Link from "next/link";
import { useT } from "@/components/language-provider";
import { formatPrice, type GamePrice } from "@/lib/catalog";

export function CheckoutPlaceholder({
  gameId,
  title,
  price,
}: {
  gameId: string;
  title: string;
  price: GamePrice | null;
}) {
  const t = useT();
  return (
    <section className="wrap cat-checkout">
      <div className="cat-panel">
        <h1>
          {price
            ? t({ en: "Payment coming soon", ro: "Plata vine în curând" })
            : t({ en: "Get the app to start playing", ro: "Descarcă aplicația ca să începi" })}
        </h1>
        <p>
          {price
            ? t({
                en: "Checkout isn't live yet. We saved your spot — you'll be able to pay here shortly.",
                ro: "Plata nu este încă activă. Ți-am reținut locul — vei putea plăti aici în curând.",
              })
            : t({
                en: "This game is free. The mobile app is where the adventure begins.",
                ro: "Acest joc este gratuit. Aventura începe în aplicația mobilă.",
              })}
        </p>
        <div className="cat-summary">
          <span>{title}</span>
          <span className="v">
            {price ? formatPrice(price) : t({ en: "Free", ro: "Gratuit" })}
          </span>
        </div>
        <Link href={`/games/${gameId}`} className="cat-back">
          {t({ en: "← Back to game", ro: "← Înapoi la joc" })}
        </Link>
      </div>
    </section>
  );
}
```

- [ ] **Step 2: Add the /checkout/[gameId] page (server, protected)**

Create `src/app/(catalog)/checkout/[gameId]/page.tsx`:

```tsx
import { notFound } from "next/navigation";
import { getPublishedGame } from "@/server/catalog/read";
import { CheckoutPlaceholder } from "@/components/catalog/checkout-placeholder";

// Auth is enforced by the proxy (`/checkout(.*)` is protected), so any request
// reaching this server component is from a signed-in user.
export default async function CheckoutPage({ params }: { params: Promise<{ gameId: string }> }) {
  const { gameId } = await params;
  const game = await getPublishedGame(gameId);
  if (!game) notFound();
  return <CheckoutPlaceholder gameId={game.id} title={game.title} price={game.price} />;
}
```

- [ ] **Step 3: Verify types compile**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: no errors.

- [ ] **Step 4: Verify the gate end-to-end (signed-out is redirected)**

Run: `npm run test:e2e -- tests/e2e/auth-gating.spec.ts -g "checkout route redirects"`
Expected: PASS — confirms the full gate: the checkout route exists but a signed-out visitor is redirected to sign-in (Task 2's test, now exercised against the real page). The CTA on the detail page links here, so the same redirect protects the CTA.

- [ ] **Step 5: Commit**

```bash
git add src/app/"(catalog)"/checkout/"[gameId]"/page.tsx \
  src/components/catalog/checkout-placeholder.tsx
git commit -m "feat(catalog): placeholder checkout page behind the auth gate"
```

---

## Task 6: Full verification pass

**Files:** none (verification only).

- [ ] **Step 1: Run the catalog integration tests**

Run: `npx vitest run tests/integration/catalog/read.test.ts`
Expected: PASS.

- [ ] **Step 2: Run the full e2e suite**

Run: `npm run test:e2e`
Expected: PASS — landing, the three protected-route redirects (studio, merchant, checkout), catalog renders, and the 404.

- [ ] **Step 3: Typecheck the whole project**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: no errors.

- [ ] **Step 4: Manual smoke (optional, recommended)**

Run `npm run dev`, then:
- Visit `/games` signed out → catalog renders with the city filter.
- Click a published game → detail page renders (no step narratives/answers visible).
- Click the CTA → redirected to `/sign-in?redirect_url=/checkout/<id>`; after signing in, land on the placeholder checkout for that game.
- Visit `/games/<random-uuid>` → 404 page.

---

## Self-Review Notes

- **Spec coverage:** §4 routes → Tasks 3/4/5 + layout; §5 read layer → Task 1; §6 gate → Task 2 (proxy) + Task 4 CTA + Task 5 page; §7 components/styling → Task 3/4/5; §8 errors/SEO → Task 4 (`notFound` + `generateMetadata`) and Task 3 empty state; §9 testing → Tasks 1–6.
- **Refinement vs spec:** `getPublishedGame` returns `null` (page calls `notFound()`) instead of throwing `NotFoundError` — cleaner for the Next page boundary; tests assert the null contract.
- **Type consistency:** `GameCard`/`PublicGameDetail`/`GamePrice`/`formatPrice` are defined once in `src/lib/catalog.ts` and reused verbatim by the read layer and all client components. Read functions are named `listPublishedGames`, `getPublishedGame`, `listCitiesWithPublishedGames` consistently across tasks.
- **Spoiler guard** is asserted in Task 1 Step 2 (the card has no `narrative`/`answerSpec`/`hints`/`steps` keys).
