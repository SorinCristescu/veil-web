# Veil — Game Cover Images on R2 — Design Spec

| | |
| --- | --- |
| **Component** | Production cover images for games — storage, serving, Studio upload, catalog rendering (`veil-web`) |
| **Status** | Approved design — ready for implementation planning |
| **Date** | 2026-06-24 |
| **Scope** | Cover images only (3D AR assets decomposed to a future spec on the same foundation) |

---

## 1. Overview

The public games catalog renders cards in an Aceternity-style "focus" layout, currently with a
decorative gradient backdrop because games have no image. This project adds **production-grade
cover images**: creators upload a cover in Studio, it's stored in Cloudflare R2, served publicly
via a CDN domain, and rendered on the catalog cards and detail page.

It reuses the repo's existing media pipeline (`mediaAssets` + presigned R2 uploads,
`src/server/media/`), filling its two gaps: there's no **public-serving** mechanism (no public
URL from an `r2Key`) and games have no **cover association**.

### Why R2 (and one media layer)

A later requirement is **3D AR assets** (`.glb`/`.gltf`/`.usdz`) — large files (5–50 MB),
uploaded by creators but consumed by the separate mobile/AR runtime and served repeatedly to
players. That workload makes **egress cost** and **large-file uploads** decisive, which is why
the storage backend is **Cloudflare R2** (zero egress, presigned large-file PUT, already
scaffolded here) for both images and future AR assets. This spec builds covers first to prove
the foundation.

---

## 2. Scope & decomposition

- **This spec:** game cover images, end to end — data model, R2 public serving, Studio
  upload UI + server actions, catalog/detail rendering. Reuses `mediaAssets`.
- **Future spec (same foundation):** 3D AR asset upload + runtime delivery. Reuses the
  identical R2 storage + `mediaAssets` model; differs only in asset `kind`, size limits,
  accepted formats, and consumer (mobile/Core runtime). Out of scope here.

**Goals**

- Creators upload/replace a game's cover image in Studio (presign → upload → confirm → set).
- Covers stored in R2, served publicly via a CDN domain, rendered with `next/image`.
- Public catalog/detail show the cover; gradient remains the no-cover fallback.
- Reuse the existing `mediaAssets` governance: alt text required, `pending`→`ready`, ownership.

**Non-goals**

- 3D AR asset storage/delivery (future spec).
- Multiple images / galleries per game (one cover; YAGNI).
- Image cropping/editing UI, or server-side transformations beyond `next/image`.
- Migrating existing `stepMedia` behavior.

---

## 3. Decisions (locked during brainstorming)

1. **Storage backend:** Cloudflare R2 for both cover images and (future) AR assets.
2. **Scope:** cover images now, **including** the creator-facing Studio upload UI. AR later.
3. **Serving:** public R2 domain / CDN (custom domain for production, `r2.dev` to start), via
   an `R2_PUBLIC_BASE_URL` env var. Not a Next proxy, not signed URLs.
4. **Association:** nullable FK `games.cover_media_asset_id → media_assets(id)` (one cover per
   game), reusing `mediaAssets` governance. Rejected: denormalized `cover_image_url` column
   (bypasses alt-text/ownership/status); separate `gameMedia` table (YAGNI).
5. I load the user-provided photos through the same pipeline once R2 env is set.

---

## 4. Data model

Add to `games` (new Drizzle migration, applied to Neon):

```
cover_media_asset_id uuid references media_assets(id)   -- nullable
```

- One cover per game. `null` = no cover (gradient fallback).
- The referenced `mediaAssets` row carries `r2Key`, `altText` (required for images),
  `contentType`, and `status` (`pending`→`ready`).
- No `ON DELETE` cascade needed (cover is optional; deleting an asset is out of scope here).

---

## 5. Storage & serving (R2, public)

- **Upload** reuses `createMediaUpload` / `confirmMediaUpload` (`src/server/media/media.ts`)
  and `createPresignedPutUrl` (`src/server/media/r2.ts`). Keys remain
  `media/<ownerClerkId>/<uuid>`.
- **Public URL:** new env `R2_PUBLIC_BASE_URL` (e.g. `https://media.veil.app` or the bucket's
  `https://<id>.r2.dev`). Public URL = `${R2_PUBLIC_BASE_URL}/${r2Key}`. A single helper
  `publicMediaUrl(r2Key)` builds it (in a server-safe module).
- **Prerequisite (user-provisioned):** an R2 bucket with public access enabled, an API token,
  and these env vars set in `.env`: `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`,
  `R2_SECRET_ACCESS_KEY`, `R2_PUBLIC_BASE_URL`. The code works once they're set (same pattern
  as the Neon `DATABASE_URL` setup).

---

## 6. Catalog read + rendering

- `src/lib/catalog.ts`: add `coverImageUrl: string | null` and `coverAlt: string | null` to
  `GameCard` and `PublicGameDetail`.
- `src/server/catalog/read.ts`: `listPublishedGames` and `getPublishedGame` `leftJoin`
  `media_assets` on `games.cover_media_asset_id`. Return `coverImageUrl` (built via
  `publicMediaUrl(r2Key)`) and `coverAlt` (the asset's `altText`) **only when the asset's
  `status = 'ready'`**; otherwise both `null`. Never select unrelated media fields.
- **Card** (`game-card.tsx`): when `coverImageUrl` is present, render it with `next/image`
  (`fill`, `object-cover`) inside `.cat-card-bg`, keeping the dark scrim gradient on top for
  title legibility. When absent, the existing gradient backdrop is the fallback. Image `alt` =
  `coverAlt ?? game.title`.
- **Detail page** (`games/[id]`): render the cover as a banner (also `next/image`), with the
  same fallback.
- **`next.config`:** add the R2 public host to `images.remotePatterns` so `next/image` allows
  it. (Host derived from `R2_PUBLIC_BASE_URL`.)

---

## 7. Studio upload UI + server actions

On the game edit page (`/studio/games/[id]/edit`), add a **"Cover image"** section:

1. File picker + **alt text** field (required).
2. `requestCoverUpload(gameId, { contentType, altText })` — server action wrapping
   `createMediaUpload` (owner-checked via the existing media flow), returns `{ assetId, uploadUrl }`.
3. Client `PUT`s the file to `uploadUrl` (R2 presigned).
4. `confirmCoverUpload(assetId, { sizeBytes })` — server action wrapping `confirmMediaUpload`
   (marks `ready`).
5. `setGameCover(gameId, assetId, creatorClerkId)` — **new authoring function**
   (`src/server/authoring/games.ts` or a new `cover.ts`), ownership-checked via
   `assertOwnsGame`, sets `games.cover_media_asset_id` and records an audit entry.
6. Preview the uploaded cover; allow replace (re-runs the flow).

**Validations:** accepted `contentType` ∈ {`image/jpeg`, `image/png`, `image/webp`}; max ~5 MB
(client-side guard + documented limit); alt text non-empty (already enforced for image assets
in `createMediaUpload`).

---

## 8. Loading the user-provided photos

Once R2 env is set, run each provided image through the pipeline (upload to R2 →
`confirmMediaUpload` → `setGameCover`) for the four seeded games, so the catalog shows real
covers immediately. This is operational (a one-off script/commands), not product code.

---

## 9. Error handling

- Missing R2 env → `requireEnv` throws on first use (same contract as `DATABASE_URL`); surfaced
  as a server error until provisioned.
- Asset not `ready` → catalog treats cover as absent (gradient fallback), never a broken image.
- Non-owner calling `setGameCover`/upload actions → `ForbiddenError` (existing pattern).
- Unsupported content type / oversize → rejected in the server action before presign.
- Unknown game/asset → `NotFoundError`.

---

## 10. Testing

**Unit / integration (Vitest, DB-backed, serial):**
- `setGameCover` sets the FK and is ownership-checked (non-owner → `ForbiddenError`).
- `listPublishedGames` / `getPublishedGame` return `coverImageUrl` + `coverAlt` for a `ready`
  cover asset; return `null` for both when the asset is `pending` or when no cover is set.
- Returned shapes expose no extra media fields (and still no step spoiler fields).
- `publicMediaUrl` builds `${R2_PUBLIC_BASE_URL}/${r2Key}` correctly.

**E2E (Playwright):**
- A seeded game with a `ready` cover renders an `<img>` on `/games` (assert `src` contains the
  R2 public host). Existing redirect/404 tests unaffected.

---

## 11. Files created / modified

**Modified**
- `src/server/db/schema.ts` — add `cover_media_asset_id` to `games` (+ generated migration).
- `src/lib/catalog.ts` — add `coverImageUrl`, `coverAlt` to the types.
- `src/server/catalog/read.ts` — join `media_assets`, return cover fields for `ready` assets.
- `src/components/catalog/game-card.tsx` — render cover via `next/image`, gradient fallback.
- `src/app/(catalog)/games/[id]/page.tsx` (+ its view) — cover banner.
- `next.config.*` — `images.remotePatterns` for the R2 public host.
- `.env` / `.env.example` — add `R2_PUBLIC_BASE_URL` (+ the other `R2_*` documented).
- `/studio/games/[id]/edit` page — "Cover image" section.

**Created**
- `src/server/media/public-url.ts` (or similar) — `publicMediaUrl(r2Key)` helper (server-safe).
- `src/server/authoring/cover.ts` (or a function in `games.ts`) — `setGameCover`.
- Studio cover server actions (`requestCoverUpload`, `confirmCoverUpload`) + the UI component.
- Migration file under `src/server/db/migrations/`.
- Tests: catalog read cover cases, `setGameCover`, `publicMediaUrl`, e2e cover render.

---

## 12. Prerequisites & rollout

1. User provisions R2: bucket + public access + API token + (ideally) a custom CDN domain.
2. Set `R2_*` and `R2_PUBLIC_BASE_URL` in `.env`; add the R2 host to `next.config`.
3. Run the new migration on Neon.
4. Restart dev server; load the provided photos via the pipeline.

---

## 13. Future hook — AR assets

The same `mediaAssets` + R2 presigned-upload + public-serving layer extends to AR `.glb`/`.usdz`
assets: add the `kind` values and larger size limits, associate assets to steps/games as the AR
authoring requires, and let the mobile/Core runtime fetch them from the same public domain
(zero egress). That is a separate spec; nothing here blocks it.
