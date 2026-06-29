# Game Cover Images on R2 — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let creators upload a game cover image (stored in Cloudflare R2, served via a public CDN domain) and render it on the public catalog cards and game detail page, reusing the existing `mediaAssets` pipeline.

**Architecture:** A nullable FK `games.cover_media_asset_id → media_assets(id)` associates one cover per game. Covers upload through the existing presigned-PUT flow (`createMediaUpload`/`confirmMediaUpload`), are served publicly as `${R2_PUBLIC_BASE_URL}/${r2Key}`, and render with `next/image` (gradient fallback when absent). A Studio section drives upload → confirm → set-cover via server actions.

**Tech Stack:** Next.js 16 (App Router, server actions, `next/image`), Drizzle ORM + Postgres (Neon prod / local `veil_test`), Cloudflare R2 via `@aws-sdk/client-s3` + presigner, Clerk, Vitest (integration), Playwright (e2e), the `.veil-landing` + catalog CSS.

## Global Constraints

- **Storage:** Cloudflare R2 for both cover images and (future) AR assets. No other storage backend.
- **Serving:** public R2 domain/CDN only. Public URL = `` `${R2_PUBLIC_BASE_URL}/${r2Key}` ``. Not a Next proxy, not signed URLs.
- **Association:** one cover per game via `games.cover_media_asset_id` (nullable FK to `media_assets`). No denormalized URL column, no gallery.
- **Reuse the media pipeline:** `createMediaUpload`/`confirmMediaUpload` (`src/server/media/media.ts`), `createPresignedPutUrl` (`src/server/media/r2.ts`). Keys remain `media/<ownerClerkId>/<uuid>`. Image assets require non-empty `altText` (already enforced).
- **Public read safety:** catalog read returns a cover only when the asset `status = 'ready'`; otherwise `coverImageUrl`/`coverAlt` are `null`. Never expose step spoiler fields (`narrative`/`answerSpec`/hints) — unchanged from prior work.
- **Accepted cover types:** `image/jpeg`, `image/png`, `image/webp`. Max ~5 MB (client-side guard).
- **Server/client split:** DB access, `auth()`, presign happen server-side; `useT`/hooks only in `"use client"` components.
- **Env (user-provisioned prerequisite):** `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BASE_URL`. Code works once set (same contract as `DATABASE_URL`).
- **Versions:** Next 16.2.9, Drizzle 0.45.x, Clerk 6.39.5. `params`/`searchParams` are Promises (await them).
- **Tests:** integration/unit via `npx vitest run <file>` (serial, DB-backed); e2e via `npm run test:e2e`.
- **Out of scope:** 3D AR asset upload/delivery (future spec); image cropping/transform UI.

---

## File Structure

**Modify**
- `src/server/db/schema.ts` — add `coverMediaAssetId` to the `games` table.
- `src/lib/catalog.ts` — add `coverImageUrl`, `coverAlt` to `GameCard` and `PublicGameDetail`.
- `src/server/catalog/read.ts` — join `media_assets`, return cover fields for `ready` assets.
- `src/components/catalog/game-card.tsx` — render cover via `next/image`, gradient fallback.
- `src/components/catalog/game-detail-view.tsx` — cover banner.
- `src/components/catalog/catalog.css` — cover image + scrim + banner styles.
- `next.config.ts` — derive `images.remotePatterns` from `R2_PUBLIC_BASE_URL`.
- `.env.example` — document `R2_PUBLIC_BASE_URL`.
- `.env.test` — add a test `R2_PUBLIC_BASE_URL` so integration tests can build URLs.
- `src/app/(studio)/studio/games/[id]/edit/page.tsx` — mount the cover section.
- `src/app/(studio)/studio/games/actions.ts` — add cover server actions.

**Create**
- `src/server/media/public-url.ts` — `publicMediaUrl(r2Key)` helper (server-safe).
- `src/server/authoring/cover.ts` — `setGameCover(gameId, assetId, creatorClerkId)`.
- `src/components/studio/cover-uploader.tsx` — `"use client"` cover upload UI.
- `tests/integration/media/public-url.test.ts`
- `tests/integration/authoring/cover.test.ts`
- (extend) `tests/integration/catalog/read.test.ts` — cover cases.
- (extend) `tests/e2e/catalog.spec.ts` — no-regression with cover field present.
- Migration file under `src/server/db/migrations/` (generated).

---

## Task 1: Schema — add the cover FK + migration

**Files:**
- Modify: `src/server/db/schema.ts` (the `games` table, around lines 38–66)
- Modify: `.env.example`
- Create: `src/server/db/migrations/<generated>.sql` (via drizzle-kit)
- Test: `tests/integration/catalog/cover-column.test.ts`

**Interfaces:**
- Consumes: existing `games`, `mediaAssets` tables; `createMediaUpload` for a valid asset id in the test.
- Produces: column `games.cover_media_asset_id uuid NULL REFERENCES media_assets(id)`, exposed in Drizzle as `games.coverMediaAssetId`.

- [ ] **Step 1: Add the column to the schema**

In `src/server/db/schema.ts`, inside the `games` table column object (after `currentVersionId`), add:

```ts
    currentVersionId: uuid("current_version_id"),
    coverMediaAssetId: uuid("cover_media_asset_id").references(() => mediaAssets.id),
```

(The `() => mediaAssets.id` lazy reference is required because `mediaAssets` is declared later in the file.)

- [ ] **Step 2: Generate the migration**

Run: `npm run db:generate`
Expected: drizzle-kit writes a new file under `src/server/db/migrations/` whose SQL is equivalent to:

```sql
ALTER TABLE "games" ADD COLUMN "cover_media_asset_id" uuid;
ALTER TABLE "games" ADD CONSTRAINT "games_cover_media_asset_id_media_assets_id_fk"
  FOREIGN KEY ("cover_media_asset_id") REFERENCES "public"."media_assets"("id") ON DELETE no action ON UPDATE no action;
```

Open the generated file and confirm it matches (column add + FK). Do not hand-edit unless the FK is missing.

- [ ] **Step 3: Document the new env var in `.env.example`**

In `.env.example`, under the existing R2 block, add:

```
# Public base URL of the R2 bucket (custom domain or *.r2.dev). Used to build public media URLs.
R2_PUBLIC_BASE_URL="https://media.example.com"
```

- [ ] **Step 4: Write the failing test**

Create `tests/integration/catalog/cover-column.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, games } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { createMediaUpload } from "@/server/media/media";

const CREATOR = "user_creator_cover_col";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

describe("games.cover_media_asset_id", () => {
  it("can be set to a media asset id and read back", async () => {
    const [city] = await db.insert(cities).values({ name: `Brasov ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId: city.id, title: "Cover Column" });
    const media = await createMediaUpload({ ownerClerkId: CREATOR, kind: "image", contentType: "image/jpeg", altText: "cover" });

    await db.update(games).set({ coverMediaAssetId: media.assetId }).where(eq(games.id, gameId));

    const [row] = await db.select({ cover: games.coverMediaAssetId }).from(games).where(eq(games.id, gameId));
    expect(row.cover).toBe(media.assetId);
  });
});
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run tests/integration/catalog/cover-column.test.ts`
Expected: PASS (the migration adds the column; the FK accepts a real asset id). Requires the local test Postgres.

- [ ] **Step 6: Commit**

```bash
git add src/server/db/schema.ts src/server/db/migrations .env.example tests/integration/catalog/cover-column.test.ts
git commit -m "feat(media): add games.cover_media_asset_id FK + migration"
```

---

## Task 2: `publicMediaUrl` helper + `setGameCover`

**Files:**
- Create: `src/server/media/public-url.ts`
- Create: `src/server/authoring/cover.ts`
- Modify: `.env.test`
- Test: `tests/integration/media/public-url.test.ts`, `tests/integration/authoring/cover.test.ts`

**Interfaces:**
- Consumes: `requireEnv` (`@/env`); `assertOwnsGame` (`@/server/authoring/ownership`); `mediaAssets`, `games` schema; `NotFoundError` (`@/server/authoring/errors`), `ForbiddenError` (`@/server/auth/roles`); `recordAudit` (`@/server/audit/audit`); `createMediaUpload` (test only).
- Produces:
  - `publicMediaUrl(r2Key: string): string` → `` `${R2_PUBLIC_BASE_URL}/${r2Key}` `` (no double slash).
  - `setGameCover(gameId: string, assetId: string, creatorClerkId: string): Promise<void>` — ownership-checked (game + asset both owned by creator); sets `games.cover_media_asset_id`.

- [ ] **Step 1: Add a test R2 public base URL to `.env.test`**

Append to `.env.test`:

```
R2_PUBLIC_BASE_URL="https://cdn.test"
```

- [ ] **Step 2: Write the failing `publicMediaUrl` test**

Create `tests/integration/media/public-url.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { publicMediaUrl } from "@/server/media/public-url";

describe("publicMediaUrl", () => {
  it("joins the base URL and key with a single slash", () => {
    // .env.test sets R2_PUBLIC_BASE_URL="https://cdn.test"
    expect(publicMediaUrl("media/user_1/abc")).toBe("https://cdn.test/media/user_1/abc");
  });

  it("does not produce a double slash if the key has a leading slash", () => {
    expect(publicMediaUrl("/media/user_1/abc")).toBe("https://cdn.test/media/user_1/abc");
  });
});
```

- [ ] **Step 3: Run it to verify it fails**

Run: `npx vitest run tests/integration/media/public-url.test.ts`
Expected: FAIL — cannot resolve `@/server/media/public-url`.

- [ ] **Step 4: Implement `publicMediaUrl`**

Create `src/server/media/public-url.ts`:

```ts
import { requireEnv } from "@/env";

/** Build the public CDN URL for an R2 object key. */
export function publicMediaUrl(r2Key: string): string {
  const base = requireEnv("R2_PUBLIC_BASE_URL").replace(/\/+$/, "");
  const key = r2Key.replace(/^\/+/, "");
  return `${base}/${key}`;
}
```

- [ ] **Step 5: Run it to verify it passes**

Run: `npx vitest run tests/integration/media/public-url.test.ts`
Expected: PASS (both cases).

- [ ] **Step 6: Write the failing `setGameCover` test**

Create `tests/integration/authoring/cover.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, games } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { createMediaUpload } from "@/server/media/media";
import { setGameCover } from "@/server/authoring/cover";
import { ForbiddenError } from "@/server/auth/roles";
import { NotFoundError } from "@/server/authoring/errors";

const CREATOR = "user_creator_cover";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [c] = await db.insert(cities).values({ name: `Sibiu ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = c.id;
});

describe("setGameCover", () => {
  it("sets the cover FK for an owned game + owned asset", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Has Cover" });
    const media = await createMediaUpload({ ownerClerkId: CREATOR, kind: "image", contentType: "image/png", altText: "a" });
    await setGameCover(gameId, media.assetId, CREATOR);
    const [row] = await db.select({ cover: games.coverMediaAssetId }).from(games).where(eq(games.id, gameId));
    expect(row.cover).toBe(media.assetId);
  });

  it("rejects a non-owner of the game", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Guard Game" });
    const media = await createMediaUpload({ ownerClerkId: CREATOR, kind: "image", contentType: "image/png", altText: "a" });
    await expect(setGameCover(gameId, media.assetId, "user_intruder")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects an asset owned by someone else", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Foreign Asset" });
    const foreign = await createMediaUpload({ ownerClerkId: "user_other", kind: "image", contentType: "image/png", altText: "a" });
    await expect(setGameCover(gameId, foreign.assetId, CREATOR)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("throws NotFoundError for an unknown asset", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "No Asset" });
    await expect(setGameCover(gameId, "00000000-0000-0000-0000-000000000000", CREATOR)).rejects.toBeInstanceOf(NotFoundError);
  });
});
```

- [ ] **Step 7: Run it to verify it fails**

Run: `npx vitest run tests/integration/authoring/cover.test.ts`
Expected: FAIL — cannot resolve `@/server/authoring/cover`.

- [ ] **Step 8: Implement `setGameCover`**

Create `src/server/authoring/cover.ts`:

```ts
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { games, mediaAssets } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { assertOwnsGame } from "./ownership";
import { NotFoundError } from "./errors";
import { ForbiddenError } from "@/server/auth/roles";

/** Set a game's cover to an image asset. Both the game and the asset must be owned by the caller. */
export async function setGameCover(gameId: string, assetId: string, creatorClerkId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await assertOwnsGame(gameId, creatorClerkId, tx);

    const [asset] = await tx
      .select({ id: mediaAssets.id, ownerClerkId: mediaAssets.ownerClerkId, kind: mediaAssets.kind })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, assetId));
    if (!asset) throw new NotFoundError("media_asset", assetId);
    if (asset.ownerClerkId !== creatorClerkId) throw new ForbiddenError("creator");

    await tx.update(games).set({ coverMediaAssetId: assetId, updatedAt: new Date() }).where(eq(games.id, gameId));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "game.cover_set", entityType: "game", entityId: gameId },
      tx,
    );
  });
}
```

- [ ] **Step 9: Run both tests to verify they pass**

Run: `npx vitest run tests/integration/media/public-url.test.ts tests/integration/authoring/cover.test.ts`
Expected: PASS (5 tests total).

- [ ] **Step 10: Commit**

```bash
git add src/server/media/public-url.ts src/server/authoring/cover.ts .env.test tests/integration/media/public-url.test.ts tests/integration/authoring/cover.test.ts
git commit -m "feat(media): publicMediaUrl helper + setGameCover (ownership-checked)"
```

---

## Task 3: Catalog read returns cover fields

**Files:**
- Modify: `src/lib/catalog.ts`
- Modify: `src/server/catalog/read.ts`
- Test: extend `tests/integration/catalog/read.test.ts`

**Interfaces:**
- Consumes: `publicMediaUrl` (Task 2); `mediaAssets` schema; existing `GameCard`/`PublicGameDetail`.
- Produces: `GameCard` and `PublicGameDetail` gain `coverImageUrl: string | null` and `coverAlt: string | null`, populated only when the joined asset `status = 'ready'`.

- [ ] **Step 1: Add the fields to the shared types**

In `src/lib/catalog.ts`, extend the interfaces:

```ts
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
  coverImageUrl: string | null;
  coverAlt: string | null;
}
```

And `PublicGameDetail` already extends `GameCard`, so it inherits the two fields — no change needed there beyond confirming it still `extends GameCard`.

- [ ] **Step 2: Write the failing read tests**

Append to `tests/integration/catalog/read.test.ts` (inside the file; reuse its existing `CREATOR`, `cityId`, `publish` helper). Add these imports at the top if missing: `import { createMediaUpload, confirmMediaUpload } from "@/server/media/media";` and `import { setGameCover } from "@/server/authoring/cover";`.

```ts
describe("cover images", () => {
  it("returns coverImageUrl + coverAlt for a READY cover asset", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "Cover Ready" });
    await addStep(g.gameId, CREATOR, { answerSpec: { type: "photo" } });
    const media = await createMediaUpload({ ownerClerkId: CREATOR, kind: "image", contentType: "image/jpeg", altText: "A gate" });
    await confirmMediaUpload(media.assetId, CREATOR);
    await setGameCover(g.gameId, media.assetId, CREATOR);
    await publish(g.gameId);

    const detail = await getPublishedGame(g.gameId);
    expect(detail!.coverImageUrl).toBe(`https://cdn.test/${media.key}`);
    expect(detail!.coverAlt).toBe("A gate");

    const card = (await listPublishedGames()).find((r) => r.id === g.gameId)!;
    expect(card.coverImageUrl).toBe(`https://cdn.test/${media.key}`);
    expect(card.coverAlt).toBe("A gate");
  });

  it("returns null cover when the asset is still PENDING (not confirmed)", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "Cover Pending" });
    await addStep(g.gameId, CREATOR, { answerSpec: { type: "photo" } });
    const media = await createMediaUpload({ ownerClerkId: CREATOR, kind: "image", contentType: "image/jpeg", altText: "x" });
    await setGameCover(g.gameId, media.assetId, CREATOR); // not confirmed -> status 'pending'
    await publish(g.gameId);

    const detail = await getPublishedGame(g.gameId);
    expect(detail!.coverImageUrl).toBeNull();
    expect(detail!.coverAlt).toBeNull();
  });

  it("returns null cover when no cover is set", async () => {
    const g = await createGame({ creatorClerkId: CREATOR, cityId, title: "No Cover" });
    await addStep(g.gameId, CREATOR, { answerSpec: { type: "photo" } });
    await publish(g.gameId);
    const detail = await getPublishedGame(g.gameId);
    expect(detail!.coverImageUrl).toBeNull();
    expect(detail!.coverAlt).toBeNull();
  });
});
```

- [ ] **Step 3: Run to verify it fails**

Run: `npx vitest run tests/integration/catalog/read.test.ts -t "cover images"`
Expected: FAIL — `coverImageUrl` is `undefined` (read functions don't select it yet).

- [ ] **Step 4: Implement the cover join in `read.ts`**

In `src/server/catalog/read.ts`, add the import:

```ts
import { games, steps, cities, gamePricing, mediaAssets } from "@/server/db/schema";
import { publicMediaUrl } from "@/server/media/public-url";
```

Add a shared helper near the top:

```ts
/** Build cover fields from a joined media asset; only "ready" assets are exposed publicly. */
function coverFields(
  r2Key: string | null,
  altText: string | null,
  status: string | null,
): { coverImageUrl: string | null; coverAlt: string | null } {
  if (status !== "ready" || !r2Key) return { coverImageUrl: null, coverAlt: null };
  return { coverImageUrl: publicMediaUrl(r2Key), coverAlt: altText };
}
```

In `listPublishedGames`, add the join and selected columns, then map them:

```ts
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
      coverKey: mediaAssets.r2Key,
      coverAlt: mediaAssets.altText,
      coverStatus: mediaAssets.status,
    })
    .from(games)
    .leftJoin(cities, eq(games.cityId, cities.id))
    .leftJoin(gamePricing, eq(gamePricing.gameId, games.id))
    .leftJoin(mediaAssets, eq(mediaAssets.id, games.coverMediaAssetId))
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
    ...coverFields(r.coverKey, r.coverAlt, r.coverStatus),
  }));
```

In `getPublishedGame`, add the same three selected columns and join, and spread `...coverFields(r.coverKey, r.coverAlt, r.coverStatus)` into the returned object:

```ts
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
      coverKey: mediaAssets.r2Key,
      coverAlt: mediaAssets.altText,
      coverStatus: mediaAssets.status,
    })
    .from(games)
    .leftJoin(cities, eq(games.cityId, cities.id))
    .leftJoin(gamePricing, eq(gamePricing.gameId, games.id))
    .leftJoin(mediaAssets, eq(mediaAssets.id, games.coverMediaAssetId))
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
    ...coverFields(r.coverKey, r.coverAlt, r.coverStatus),
  };
```

- [ ] **Step 5: Run to verify it passes**

Run: `npx vitest run tests/integration/catalog/read.test.ts`
Expected: PASS (all existing cases + the 3 new cover cases).

- [ ] **Step 6: Commit**

```bash
git add src/lib/catalog.ts src/server/catalog/read.ts tests/integration/catalog/read.test.ts
git commit -m "feat(catalog): expose cover image url/alt (ready assets only)"
```

---

## Task 4: Render covers on cards + detail (next/image)

**Files:**
- Modify: `next.config.ts`
- Modify: `src/components/catalog/game-card.tsx`
- Modify: `src/components/catalog/game-detail-view.tsx`
- Modify: `src/components/catalog/catalog.css`
- Test: `npx tsc --noEmit`; extend `tests/e2e/catalog.spec.ts`

**Interfaces:**
- Consumes: `GameCard.coverImageUrl` / `coverAlt` (Task 3); `next/image`.
- Produces: cards/detail render the cover image when present; gradient fallback otherwise.

- [ ] **Step 1: Allow the R2 host in `next.config.ts`**

Replace `next.config.ts` with:

```ts
import type { NextConfig } from "next";

// Allow next/image to load covers from the public R2 domain (derived from env).
function r2RemotePatterns(): NonNullable<NextConfig["images"]>["remotePatterns"] {
  const base = process.env.R2_PUBLIC_BASE_URL;
  if (!base) return [];
  try {
    const u = new URL(base);
    return [{ protocol: u.protocol.replace(":", "") as "http" | "https", hostname: u.hostname }];
  } catch {
    return [];
  }
}

const nextConfig: NextConfig = {
  images: {
    remotePatterns: r2RemotePatterns(),
  },
};

export default nextConfig;
```

- [ ] **Step 2: Render the cover in the card**

Replace `src/components/catalog/game-card.tsx` with:

```tsx
"use client";

import Image from "next/image";
import Link from "next/link";
import { useT } from "@/components/language-provider";
import type { GameCard as GameCardData } from "@/lib/catalog";
import { PriceBadge } from "./price-badge";

export function GameCard({ game }: { game: GameCardData }) {
  const t = useT();
  return (
    <Link href={`/games/${game.id}`} className="cat-card">
      <div className="cat-card-bg" aria-hidden />
      {game.coverImageUrl ? (
        <Image
          className="cat-card-img"
          src={game.coverImageUrl}
          alt={game.coverAlt ?? game.title}
          fill
          sizes="(max-width: 560px) 100vw, (max-width: 900px) 50vw, 33vw"
        />
      ) : null}
      <div className="cat-card-scrim" aria-hidden />
      <div className="cat-card-price">
        <PriceBadge price={game.price} />
      </div>
      <div className="cat-card-body">
        {game.cityName ? <span className="cat-city">{game.cityName}</span> : null}
        <h3>{game.title}</h3>
        <div className="cat-meta">
          {game.difficulty ? <span>{game.difficulty}</span> : null}
          {game.durationMinutes ? <span>{`${game.durationMinutes} min`}</span> : null}
          <span>{t({ en: `${game.stepCount} stops`, ro: `${game.stepCount} opriri` })}</span>
          {game.usesAr ? <span>{t({ en: "AR", ro: "AR" })}</span> : null}
        </div>
      </div>
    </Link>
  );
}
```

- [ ] **Step 3: Add the cover/scrim CSS**

In `src/components/catalog/catalog.css`, immediately after the `.veil-landing .cat-card-bg` (and its light-mode) rules, add:

```css
.veil-landing .cat-card-img {
  position: absolute;
  inset: 0;
  z-index: 0;
  object-fit: cover;
}
/* legibility scrim over the cover image (harmless when there is no image) */
.veil-landing .cat-card-scrim {
  position: absolute;
  inset: 0;
  z-index: 0;
  background: linear-gradient(180deg, transparent 35%, color-mix(in srgb, var(--ink) 78%, transparent));
}
```

(The `.cat-card-body` is already `position: relative; z-index: 1`, so it stays above the image and scrim. The `.cat-card-price` is `z-index: 2`.)

- [ ] **Step 4: Add the cover banner to the detail view**

In `src/components/catalog/game-detail-view.tsx`, add `import Image from "next/image";` at the top, and insert a banner as the first child inside the `<section className="wrap cat-detail">` (before the city eyebrow):

```tsx
      {game.coverImageUrl ? (
        <div className="cat-detail-cover">
          <Image
            src={game.coverImageUrl}
            alt={game.coverAlt ?? game.title}
            fill
            sizes="(max-width: 820px) 100vw, 820px"
            className="cat-detail-cover-img"
            priority
          />
        </div>
      ) : null}
```

Then add to `src/components/catalog/catalog.css` (in the detail section):

```css
.veil-landing .cat-detail-cover {
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  border-radius: var(--rad);
  overflow: hidden;
  border: 1px solid var(--l-border);
  margin-bottom: 24px;
}
.veil-landing .cat-detail-cover-img {
  object-fit: cover;
}
```

- [ ] **Step 5: Verify types compile**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: no errors.

- [ ] **Step 6: Add a no-regression e2e (cover field present, none set yet)**

The seeded games have no cover, so the catalog must still render. Confirm the existing test in `tests/e2e/catalog.spec.ts` still asserts the heading. Add one explicit check that the grid renders cards without a cover (gradient fallback):

```ts
test("catalog renders cards even when games have no cover image", async ({ page }) => {
  await page.goto("/games");
  await expect(page.getByRole("heading", { name: /^Games$/ })).toBeVisible();
  // at least one card link present (seeded games, no covers) — no broken <img> required
  await expect(page.locator("a.cat-card").first()).toBeVisible();
});
```

- [ ] **Step 7: Run the e2e**

Run: `npm run test:e2e -- tests/e2e/catalog.spec.ts -g "no cover image"`
Expected: PASS (against a dev server with `DATABASE_URL` set; covers absent → gradient fallback, cards still render).

- [ ] **Step 8: Commit**

```bash
git add next.config.ts src/components/catalog/game-card.tsx src/components/catalog/game-detail-view.tsx src/components/catalog/catalog.css tests/e2e/catalog.spec.ts
git commit -m "feat(catalog): render cover image on cards + detail (next/image), gradient fallback"
```

> **Note (manual, gated on R2):** Full cover-image rendering can only be exercised end-to-end once `R2_PUBLIC_BASE_URL` is set and a game has a `ready` cover (Task 6). Until then the gradient fallback is the verified path; the read-layer cover logic is covered by Task 3 integration tests.

---

## Task 5: Studio cover upload (server actions + UI)

**Files:**
- Modify: `src/app/(studio)/studio/games/actions.ts`
- Create: `src/components/studio/cover-uploader.tsx`
- Modify: `src/app/(studio)/studio/games/[id]/edit/page.tsx`
- Test: `npx tsc --noEmit`; manual upload check (gated on R2)

**Interfaces:**
- Consumes: `getCurrentUser` (`@/server/auth/roles`); `createMediaUpload`, `confirmMediaUpload` (`@/server/media/media`); `setGameCover` (Task 2).
- Produces: server actions `requestCoverUpload(gameId, input)`, `confirmCoverUpload(input)`; client component `CoverUploader`.

- [ ] **Step 1: Add the cover server actions**

Append to `src/app/(studio)/studio/games/actions.ts`:

```ts
import { createMediaUpload, confirmMediaUpload } from "@/server/media/media";
import { setGameCover } from "@/server/authoring/cover";

const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type RequestCoverResult =
  | { ok: true; assetId: string; uploadUrl: string }
  | { ok: false; error: string };

export async function requestCoverUpload(
  gameId: string,
  input: { contentType: string; altText: string },
): Promise<RequestCoverResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    if (!COVER_TYPES.includes(input.contentType)) return { ok: false, error: "Use a JPEG, PNG, or WebP image" };
    if (!input.altText.trim()) return { ok: false, error: "Alt text is required" };
    const { assetId, uploadUrl } = await createMediaUpload({
      ownerClerkId: user.clerkId,
      kind: "image",
      contentType: input.contentType,
      altText: input.altText,
    });
    return { ok: true, assetId, uploadUrl };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to start upload" };
  }
}

export type ConfirmCoverResult = { ok: true } | { ok: false; error: string };

export async function confirmCoverUpload(input: {
  gameId: string;
  assetId: string;
  sizeBytes?: number;
}): Promise<ConfirmCoverResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await confirmMediaUpload(input.assetId, user.clerkId, { sizeBytes: input.sizeBytes });
    await setGameCover(input.gameId, input.assetId, user.clerkId);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to save cover" };
  }
}
```

- [ ] **Step 2: Build the CoverUploader client component**

Create `src/components/studio/cover-uploader.tsx`:

```tsx
"use client";

import * as React from "react";
import Image from "next/image";
import { requestCoverUpload, confirmCoverUpload } from "@/app/(studio)/studio/games/actions";

const MAX_BYTES = 5 * 1024 * 1024;
const grotesk = "font-[family-name:var(--font-grotesk)]";

export function CoverUploader({ gameId, initialUrl }: { gameId: string; initialUrl: string | null }) {
  const [altText, setAltText] = React.useState("");
  const [preview, setPreview] = React.useState<string | null>(initialUrl);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (file.size > MAX_BYTES) {
      setError("Image must be 5 MB or smaller");
      return;
    }
    if (!altText.trim()) {
      setError("Add alt text first (describe the image)");
      return;
    }
    setBusy(true);
    try {
      const req = await requestCoverUpload(gameId, { contentType: file.type, altText });
      if (!req.ok) {
        setError(req.error);
        return;
      }
      const put = await fetch(req.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      if (!put.ok) {
        setError("Upload to storage failed");
        return;
      }
      const done = await confirmCoverUpload({ gameId, assetId: req.assetId, sizeBytes: file.size });
      if (!done.ok) {
        setError(done.error);
        return;
      }
      setPreview(URL.createObjectURL(file));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      {preview ? (
        <div className="relative h-40 w-full overflow-hidden rounded-md border border-border">
          <Image src={preview} alt="Cover preview" fill className="object-cover" unoptimized />
        </div>
      ) : null}
      <label className={`block text-sm text-muted-foreground ${grotesk}`}>
        Alt text (required)
        <input
          value={altText}
          onChange={(e) => setAltText(e.target.value)}
          placeholder="A stone gate in the old city"
          className="mt-1 h-10 w-full rounded-md border border-border bg-background px-3 text-sm text-foreground"
        />
      </label>
      <input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={onFile} className={`text-sm ${grotesk}`} />
      {error ? <p role="alert" className={`text-sm text-destructive ${grotesk}`}>{error}</p> : null}
      {busy ? <p className={`text-sm text-muted-foreground ${grotesk}`}>Uploading…</p> : null}
    </div>
  );
}
```

- [ ] **Step 3: Mount the uploader on the edit page**

In `src/app/(studio)/studio/games/[id]/edit/page.tsx`:
1. Add imports: `import { CoverUploader } from "@/components/studio/cover-uploader";` and `import { DashCard } from "@/components/dashboard/widgets";` (already imported — confirm).
2. The page already loads via `loadBuilder`. Render the uploader in the page body (e.g., inside the existing grid, as its own card). Add this block where section cards are rendered:

```tsx
        <DashCard title="Cover image">
          <CoverUploader gameId={id} initialUrl={null} />
        </DashCard>
```

(`initialUrl` is `null` for now; wiring the existing cover URL into the builder is a follow-up — the uploader still previews the just-uploaded file from a local object URL.)

- [ ] **Step 4: Verify types compile**

Run: `npx tsc --noEmit -p tsconfig.json`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add "src/app/(studio)/studio/games/actions.ts" src/components/studio/cover-uploader.tsx "src/app/(studio)/studio/games/[id]/edit/page.tsx"
git commit -m "feat(studio): cover image uploader (presign -> upload -> confirm -> set cover)"
```

> **Note (manual, gated on R2):** The upload round-trip can only be exercised once the `R2_*` env vars are set (Task 6). The action logic delegates to already-tested functions (`createMediaUpload`/`confirmMediaUpload`/`setGameCover`); this task's automated gate is `tsc`.

---

## Task 6: Provision, wire env, load photos, verify

**Files:** none (operational + verification). Requires the user to provide R2 credentials and the cover photos.

- [ ] **Step 1: Confirm R2 provisioning + env**

Ensure `.env` has all five set (user-provisioned): `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BASE_URL`. Verify presence (no secrets printed):

Run: `for k in R2_ENDPOINT R2_BUCKET R2_ACCESS_KEY_ID R2_SECRET_ACCESS_KEY R2_PUBLIC_BASE_URL; do grep -q "^$k=\"..\+\"" .env && echo "$k: set" || echo "$k: MISSING"; done`
Expected: all five `set`.

- [ ] **Step 2: Apply the migration to Neon**

Run: `DATABASE_URL="$(grep '^DATABASE_URL=' .env | head -1 | sed 's/^DATABASE_URL=//; s/^"//; s/"$//')" npm run db:migrate`
Expected: completes without error (adds `cover_media_asset_id`).

- [ ] **Step 3: Load the provided cover photos**

For each provided image + target game, run the pipeline (a one-off `tsx` script the implementer writes under `scripts/`, or controller-run commands): `createMediaUpload` → `PUT` the file to the returned `uploadUrl` → `confirmMediaUpload` → `setGameCover(gameId, assetId, 'seed_demo')`. Use `creator_clerk_id = 'seed_demo'` to match the seeded games (so ownership checks pass). Verify the asset is `ready` and the FK is set:

Run (per game, after upload): `psql "$DBURL" -tAc "SELECT g.title, m.status FROM games g JOIN media_assets m ON m.id=g.cover_media_asset_id WHERE g.creator_clerk_id='seed_demo';"`
Expected: each seeded game lists its cover with status `ready`.

- [ ] **Step 4: Restart the dev server and verify rendering**

Restart `npm run dev` (loads new env). Then:
Run: `curl -s http://localhost:3000/games | grep -oE 'cat-card-img|<img'` (expect matches once covers are set)
And visit `/games` + a detail page: covers render via `next/image`; cards without covers still show the gradient.

- [ ] **Step 5: Full verification**

Run: `npx vitest run tests/integration` (expect all green, including new cover tests)
Run: `npx tsc --noEmit -p tsconfig.json` (expect clean)
Run: `npm run test:e2e` (expect green)

---

## Self-Review Notes

- **Spec coverage:** §4 data model → Task 1; §5 storage/serving (`publicMediaUrl`, env) → Task 2 + Task 6; §6 read + rendering → Task 3 (read) + Task 4 (render, next.config); §7 Studio upload + actions → Task 5; §8 load photos → Task 6; §9 error handling → Task 2 (`ForbiddenError`/`NotFoundError`), Task 4 (fallback), Task 5 (type/size guards); §10 testing → Tasks 1–4 + 6.
- **Type consistency:** `coverImageUrl`/`coverAlt` defined in Task 3 (`src/lib/catalog.ts`) and consumed verbatim in Task 4. `setGameCover(gameId, assetId, creatorClerkId)` and `publicMediaUrl(r2Key)` signatures are identical across Tasks 2/3/5/6. Server actions `requestCoverUpload`/`confirmCoverUpload` names match between Task 5 definition and the `CoverUploader` import.
- **Gated work flagged:** Tasks 4 and 5 note that full image round-trip requires R2 env (Task 6); their automated gates are integration tests (read logic) + `tsc`, with manual verification documented — not silently skipped.
- **Reused, not rebuilt:** upload uses existing `createMediaUpload`/`confirmMediaUpload`; ownership uses existing `assertOwnsGame`; errors use existing `ForbiddenError`/`NotFoundError`.
