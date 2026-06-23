# Veil Studio+Admin — Media, Pricing & Bundles Implementation Plan (Plan 2b)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the authoring data model with media uploads (R2 presigned URLs + `media_assets` + step attachment), per-game pricing with a commission snapshot, and creator bundles — all as ownership-checked, audited backend services.

**Architecture:** Extends the Authoring Domain (Plan 2). A new `src/server/media/*` module owns R2 (S3-compatible) presigned uploads and the `media_assets`/`step_media` tables; `src/server/authoring/pricing.ts` and `bundles.ts` add `game_pricing` and `bundles`/`bundle_items`. Reuses the established `ownership` guard (`assertOwnsGame`, `assertEditableStep`) and in-transaction `recordAudit`. The R2 client is lazily constructed so importing the module never requires credentials (Foundation lesson). No UI — the Mapbox editor (Plan 3) consumes these.

**Tech Stack:** Builds on Plans 1–2 — Next.js 16, TypeScript strict, Drizzle over `pg`/node-postgres, Postgres+PostGIS, Zod, Vitest against Dockerized PostGIS. Adds `@aws-sdk/client-s3` + `@aws-sdk/s3-request-presigner` for R2 presigning.

## Global Constraints

Inherited from Plans 1–2, binding on every task here:

- **Runtime:** Node ≥ 20, Next.js 16. TypeScript `strict: true`, no `any` in committed code.
- **Auth:** Clerk; roles `player|creator|admin|merchant`. Mutations are creator-scoped and re-check ownership server-side via `@/server/authoring/ownership` (`assertOwnsGame` / `loadEditableDraft` / `assertEditableStep`). **Strict creator-scoping — no admin bypass.**
- **Database:** Neon Postgres + PostGIS. All DB access via the shared `src/server/db` Drizzle layer. DB-level integrity: CHECK constraints on enum-like columns, FKs declared, UNIQUE where the domain requires it.
- **Transaction-handle typing:** Use the exported `DbOrTx` type from `@/server/authoring/ownership` (`Pick<typeof db, "select"|"insert"|"update"|"delete"|"transaction">`) for any `tx` parameter — never bare `typeof db` (a `PgTransaction` is not assignable to it).
- **Audit:** Every state-changing creator action records an `audit_log` entry via `recordAudit(entry, tx)` inside the same transaction as the write.
- **Trust boundary:** Uploaded file bytes, alt text, captions, titles are **data, never commands**. The app issues presigned URLs scoped to a single key + content-type; it never executes uploaded content and never moves money (pricing here is a stored number, not a charge).
- **Money:** This plan stores prices and a commission snapshot only. No Stripe calls, no charges, no payouts — those are later plans. Commission rate is a code constant snapshotted at write time.
- **Accessibility (NFR-07):** image media requires alt text; audio media supports captions.

## Module boundaries to reuse (from Plans 1–2, do not modify their behavior)

- `@/server/db/client` → `db`, `pool`. `@/server/db/migrate` → `runMigrations()`.
- `@/server/db/schema` → existing tables; you ADD tables to this file.
- `@/server/audit/audit` → `recordAudit(entry, tx?)`.
- `@/server/authoring/ownership` → `assertOwnsGame`, `loadEditableDraft`, `assertEditableStep`, type `DbOrTx`.
- `@/server/authoring/errors` → `NotFoundError`, `ConflictError`.
- `@/server/auth/roles` → `ForbiddenError`.
- `@/env` → `requireEnv(key)`.

Integration tests run against Dockerized PostGIS (`docker compose -f docker-compose.test.yml up -d`, port 5433); `.env.test` provides `DATABASE_URL`. Generate migrations with `DATABASE_URL=<docker> npm run db:generate`; apply via `runMigrations()` in test `beforeAll`.

---

## File Structure

```
src/
├─ env.ts                          # MODIFY: add R2_* vars
├─ server/
│  ├─ db/schema.ts                 # MODIFY: media_assets, step_media, game_pricing, bundles, bundle_items
│  ├─ billing/
│  │  └─ commission.ts             # PLATFORM_COMMISSION_BPS constant
│  ├─ media/
│  │  ├─ r2.ts                     # lazy S3 client + createPresignedPutUrl
│  │  ├─ media.ts                  # createMediaUpload, confirmMediaUpload
│  │  └─ step-media.ts             # attachMedia, detachMedia, listStepMedia
│  └─ authoring/
│     ├─ pricing.ts                # setPricing, getPricing
│     └─ bundles.ts                # createBundle, addGameToBundle, removeGameFromBundle, listBundlesForCreator, getBundle
tests/
├─ unit/r2.test.ts
└─ integration/
   ├─ media/media.test.ts
   ├─ media/step-media.test.ts
   └─ authoring/{pricing,bundles}.test.ts
```

---

### Task 1: Media schema + R2 presigned upload

Add the `media_assets` table and the R2 presigning service. The R2 client is lazy so importing never needs credentials.

**Files:**
- Modify: `src/env.ts`, `src/server/db/schema.ts`
- Create: `src/server/media/r2.ts`, `src/server/media/media.ts`
- Create migration under `src/server/db/migrations/`
- Test: `tests/unit/r2.test.ts`, `tests/integration/media/media.test.ts`

**Interfaces:**
- Consumes: `db`, `recordAudit`, `requireEnv`, `NotFoundError`, `ForbiddenError`.
- Produces:
  - `src/env.ts`: adds optional `R2_ENDPOINT`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` to the schema (parsed lazily; `requireEnv` enforces presence at use).
  - Table `mediaAssets` exported from `@/server/db/schema`: `id` uuid pk, `ownerClerkId` text not null, `r2Key` text not null unique, `kind` text not null `CHECK (kind IN ('image','audio'))`, `contentType` text not null, `altText` text, `captions` text, `sizeBytes` integer, `status` text not null default `'pending'` `CHECK (status IN ('pending','ready'))`, `createdAt`.
  - `@/server/media/r2` → `createPresignedPutUrl(key: string, contentType: string, expiresInSeconds?: number): Promise<string>` (lazy `S3Client`, `region: 'auto'`, R2 endpoint).
  - `@/server/media/media` →
    - `createMediaUpload(input: { ownerClerkId: string; kind: 'image' | 'audio'; contentType: string; altText?: string; captions?: string }): Promise<{ assetId: string; key: string; uploadUrl: string }>` — for `kind:'image'` requires non-empty `altText` (throws `Error` otherwise); inserts a `pending` `media_assets` row with a generated key `media/{ownerClerkId}/{uuid}`; returns a presigned PUT URL. Audited (`media.upload_created`).
    - `confirmMediaUpload(assetId: string, ownerClerkId: string, input?: { sizeBytes?: number }): Promise<void>` — owner-checked (`ForbiddenError` if not owner, `NotFoundError` if missing); sets `status='ready'` and `sizeBytes`. Audited (`media.confirmed`).

- [ ] **Step 1: Install the AWS SDK presigner**

Run:
```bash
npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner
```
Expected: both packages added, no errors.

- [ ] **Step 2: Add R2 env vars + dummy test values**

In `src/env.ts`, extend the Zod schema object with these keys (merge into the existing `z.object({...})` and the `schema.partial().parse({...})` call — keep the existing keys):

```ts
  R2_ENDPOINT: z.string().url(),
  R2_BUCKET: z.string().min(1),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
```
and in the `parse({...})` object:
```ts
  R2_ENDPOINT: process.env.R2_ENDPOINT,
  R2_BUCKET: process.env.R2_BUCKET,
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
```

Append to `.env.test` (dummy values — the presigner signs offline, no network):
```bash
R2_ENDPOINT="https://example.r2.cloudflarestorage.com"
R2_BUCKET="veil-test"
R2_ACCESS_KEY_ID="testkey"
R2_SECRET_ACCESS_KEY="testsecret"
```
Also document these four in `.env.example` (with placeholder values).

- [ ] **Step 3: Write the failing presign unit test**

Create `tests/unit/r2.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { createPresignedPutUrl } from "@/server/media/r2";

describe("createPresignedPutUrl", () => {
  it("produces a signed URL for the key and bucket without network access", async () => {
    const url = await createPresignedPutUrl("media/user_1/abc.jpg", "image/jpeg");
    expect(url).toContain("media/user_1/abc.jpg");
    expect(url).toContain("veil-test"); // bucket in host or path
    expect(url).toContain("X-Amz-Signature=");
    expect(url).toContain("X-Amz-Expires=");
  });
});
```

- [ ] **Step 4: Run it to verify it fails**

Run: `npm test -- tests/unit/r2.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 5: Implement the R2 client**

Create `src/server/media/r2.ts`:

```ts
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { requireEnv } from "@/env";

let client: S3Client | null = null;

// Lazy so importing this module never requires R2 credentials (e.g. in unrelated tests).
function s3(): S3Client {
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: requireEnv("R2_ENDPOINT"),
      credentials: {
        accessKeyId: requireEnv("R2_ACCESS_KEY_ID"),
        secretAccessKey: requireEnv("R2_SECRET_ACCESS_KEY"),
      },
    });
  }
  return client;
}

export async function createPresignedPutUrl(
  key: string,
  contentType: string,
  expiresInSeconds = 600,
): Promise<string> {
  const command = new PutObjectCommand({
    Bucket: requireEnv("R2_BUCKET"),
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(s3(), command, { expiresIn: expiresInSeconds });
}
```

- [ ] **Step 6: Run the unit test to verify it passes**

Run: `npm test -- tests/unit/r2.test.ts`
Expected: PASS — the signed URL contains the key, bucket, and AWS signature query params.

- [ ] **Step 7: Write the failing media integration test**

Create `tests/integration/media/media.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { db } from "@/server/db/client";
import { mediaAssets } from "@/server/db/schema";
import { createMediaUpload, confirmMediaUpload } from "@/server/media/media";
import { ForbiddenError } from "@/server/auth/roles";
import { eq } from "drizzle-orm";

const OWNER = "user_media_owner";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

describe("createMediaUpload", () => {
  it("creates a pending asset with a presigned URL and a namespaced key", async () => {
    const r = await createMediaUpload({
      ownerClerkId: OWNER,
      kind: "image",
      contentType: "image/jpeg",
      altText: "A bronze statue",
    });
    expect(r.key.startsWith(`media/${OWNER}/`)).toBe(true);
    expect(r.uploadUrl).toContain("X-Amz-Signature=");
    const [row] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, r.assetId));
    expect(row.status).toBe("pending");
    expect(row.altText).toBe("A bronze statue");
  });

  it("requires alt text for images", async () => {
    await expect(
      createMediaUpload({ ownerClerkId: OWNER, kind: "image", contentType: "image/png" }),
    ).rejects.toThrow();
  });

  it("allows audio without alt text", async () => {
    const r = await createMediaUpload({ ownerClerkId: OWNER, kind: "audio", contentType: "audio/mpeg" });
    expect(r.assetId).toBeTruthy();
  });
});

describe("confirmMediaUpload", () => {
  it("marks an owned asset ready and rejects a non-owner", async () => {
    const r = await createMediaUpload({ ownerClerkId: OWNER, kind: "audio", contentType: "audio/mpeg" });
    await expect(confirmMediaUpload(r.assetId, "user_intruder")).rejects.toBeInstanceOf(ForbiddenError);
    await confirmMediaUpload(r.assetId, OWNER, { sizeBytes: 12345 });
    const [row] = await db.select().from(mediaAssets).where(eq(mediaAssets.id, r.assetId));
    expect(row.status).toBe("ready");
    expect(row.sizeBytes).toBe(12345);
  });
});
```

- [ ] **Step 8: Add the `mediaAssets` table**

Append to `src/server/db/schema.ts` (reuse the existing `check`, `unique`, `integer`, etc. imports):

```ts
export const mediaAssets = pgTable(
  "media_assets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerClerkId: text("owner_clerk_id").notNull(),
    r2Key: text("r2_key").notNull().unique(),
    kind: text("kind").notNull(),
    contentType: text("content_type").notNull(),
    altText: text("alt_text"),
    captions: text("captions"),
    sizeBytes: integer("size_bytes"),
    status: text("status").notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("media_assets_kind_check", sql`${t.kind} IN ('image','audio')`),
    check("media_assets_status_check", sql`${t.status} IN ('pending','ready')`),
  ],
);
```

- [ ] **Step 9: Implement the media service**

Create `src/server/media/media.ts`:

```ts
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { mediaAssets } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { createPresignedPutUrl } from "./r2";
import { NotFoundError } from "@/server/authoring/errors";
import { ForbiddenError } from "@/server/auth/roles";

export interface CreateMediaUploadInput {
  ownerClerkId: string;
  kind: "image" | "audio";
  contentType: string;
  altText?: string;
  captions?: string;
}

export async function createMediaUpload(
  input: CreateMediaUploadInput,
): Promise<{ assetId: string; key: string; uploadUrl: string }> {
  if (input.kind === "image" && !input.altText?.trim()) {
    throw new Error("Image media requires alt text (accessibility)");
  }
  const key = `media/${input.ownerClerkId}/${randomUUID()}`;
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(mediaAssets)
      .values({
        ownerClerkId: input.ownerClerkId,
        r2Key: key,
        kind: input.kind,
        contentType: input.contentType,
        altText: input.altText,
        captions: input.captions,
        status: "pending",
      })
      .returning({ id: mediaAssets.id });
    const uploadUrl = await createPresignedPutUrl(key, input.contentType);
    await recordAudit(
      { actorClerkId: input.ownerClerkId, action: "media.upload_created", entityType: "media_asset", entityId: row.id },
      tx,
    );
    return { assetId: row.id, key, uploadUrl };
  });
}

export async function confirmMediaUpload(
  assetId: string,
  ownerClerkId: string,
  input?: { sizeBytes?: number },
): Promise<void> {
  await db.transaction(async (tx) => {
    const [asset] = await tx
      .select({ id: mediaAssets.id, ownerClerkId: mediaAssets.ownerClerkId })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, assetId));
    if (!asset) throw new NotFoundError("media_asset", assetId);
    if (asset.ownerClerkId !== ownerClerkId) throw new ForbiddenError("creator");
    await tx
      .update(mediaAssets)
      .set({ status: "ready", sizeBytes: input?.sizeBytes })
      .where(eq(mediaAssets.id, assetId));
    await recordAudit(
      { actorClerkId: ownerClerkId, action: "media.confirmed", entityType: "media_asset", entityId: assetId },
      tx,
    );
  });
}
```

- [ ] **Step 10: Generate the migration, run tests**

Run:
```bash
DATABASE_URL="postgresql://veil:veil@localhost:5433/veil_test?sslmode=disable" npm run db:generate
npm test -- tests/unit/r2.test.ts
npm run test:int -- tests/integration/media/media.test.ts
```
Expected: migration adds `media_assets` with the two CHECKs + unique key; unit + integration tests PASS.

- [ ] **Step 11: Typecheck and commit**

Run: `npx tsc --noEmit` → clean.
```bash
git add -A
git commit -m "feat(media): media_assets schema + R2 presigned upload service"
```

---

### Task 2: Attach media to steps

Add the `step_media` join table and ownership-checked attach/detach/list services.

**Files:**
- Modify: `src/server/db/schema.ts`
- Create: `src/server/media/step-media.ts`
- Create migration under `src/server/db/migrations/`
- Test: `tests/integration/media/step-media.test.ts`

**Interfaces:**
- Consumes: `assertEditableStep` (from `@/server/authoring/steps`), `mediaAssets`, `recordAudit`, `NotFoundError`, `ConflictError`, `ForbiddenError`.
- Produces:
  - Table `stepMedia` exported from `@/server/db/schema`: `id` uuid pk, `stepId` uuid not null → `steps.id`, `mediaAssetId` uuid not null → `mediaAssets.id`, `orderIndex` integer not null, `createdAt`, `UNIQUE(stepId, mediaAssetId)`.
  - `@/server/media/step-media` →
    - `attachMedia(stepId: string, mediaAssetId: string, creatorClerkId: string): Promise<{ id: string; orderIndex: number }>` — asserts the caller owns the step's game + draft (`assertEditableStep`) AND owns the media asset (`ForbiddenError` otherwise); appends at `orderIndex = max+1`; throws `ConflictError` if already attached. Audited (`step.media_attached`).
    - `detachMedia(stepId: string, mediaAssetId: string, creatorClerkId: string): Promise<void>` — re-compacts `orderIndex`. Audited (`step.media_detached`).
    - `listStepMedia(stepId: string, creatorClerkId: string): Promise<Array<{ mediaAssetId: string; orderIndex: number; kind: string; r2Key: string; altText: string | null }>>` — ownership-checked read, ordered by `orderIndex`.

- [ ] **Step 1: Write the failing test**

Create `tests/integration/media/step-media.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { addStep } from "@/server/authoring/steps";
import { createMediaUpload } from "@/server/media/media";
import { attachMedia, detachMedia, listStepMedia } from "@/server/media/step-media";
import { ConflictError } from "@/server/authoring/errors";
import { ForbiddenError } from "@/server/auth/roles";

const CREATOR = "user_creator_sm";
let cityId: string;
let stepId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [c] = await db.insert(cities).values({ name: `Timisoara ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = c.id;
  const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Media Game" });
  ({ stepId } = await addStep(gameId, CREATOR, { answerSpec: { type: "photo" } }));
});

describe("attachMedia / listStepMedia / detachMedia", () => {
  it("attaches owned media, lists in order, rejects duplicates, and re-compacts on detach", async () => {
    const m0 = await createMediaUpload({ ownerClerkId: CREATOR, kind: "image", contentType: "image/jpeg", altText: "x" });
    const m1 = await createMediaUpload({ ownerClerkId: CREATOR, kind: "audio", contentType: "audio/mpeg" });
    const a0 = await attachMedia(stepId, m0.assetId, CREATOR);
    const a1 = await attachMedia(stepId, m1.assetId, CREATOR);
    expect([a0.orderIndex, a1.orderIndex]).toEqual([0, 1]);
    await expect(attachMedia(stepId, m0.assetId, CREATOR)).rejects.toBeInstanceOf(ConflictError);

    const list = await listStepMedia(stepId, CREATOR);
    expect(list.map((x) => x.mediaAssetId)).toEqual([m0.assetId, m1.assetId]);

    await detachMedia(stepId, m0.assetId, CREATOR);
    const after = await listStepMedia(stepId, CREATOR);
    expect(after.map((x) => x.orderIndex)).toEqual([0]);
    expect(after[0].mediaAssetId).toBe(m1.assetId);
  });

  it("rejects attaching media the caller does not own", async () => {
    const foreign = await createMediaUpload({ ownerClerkId: "user_other", kind: "audio", contentType: "audio/mpeg" });
    await expect(attachMedia(stepId, foreign.assetId, CREATOR)).rejects.toBeInstanceOf(ForbiddenError);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run test:int -- tests/integration/media/step-media.test.ts`
Expected: FAIL — `stepMedia` table / module not found.

- [ ] **Step 3: Add the `stepMedia` table**

Append to `src/server/db/schema.ts`:

```ts
export const stepMedia = pgTable(
  "step_media",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    stepId: uuid("step_id")
      .notNull()
      .references(() => steps.id),
    mediaAssetId: uuid("media_asset_id")
      .notNull()
      .references(() => mediaAssets.id),
    orderIndex: integer("order_index").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("step_media_step_asset_unique").on(t.stepId, t.mediaAssetId)],
);
```

- [ ] **Step 4: Implement the step-media service**

Create `src/server/media/step-media.ts`:

```ts
import { eq, and, gt, asc, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { stepMedia, mediaAssets } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { assertEditableStep } from "@/server/authoring/steps";
import { NotFoundError, ConflictError } from "@/server/authoring/errors";
import { ForbiddenError } from "@/server/auth/roles";

export async function attachMedia(
  stepId: string,
  mediaAssetId: string,
  creatorClerkId: string,
): Promise<{ id: string; orderIndex: number }> {
  return db.transaction(async (tx) => {
    await assertEditableStep(stepId, creatorClerkId, tx);
    const [asset] = await tx
      .select({ id: mediaAssets.id, ownerClerkId: mediaAssets.ownerClerkId })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, mediaAssetId));
    if (!asset) throw new NotFoundError("media_asset", mediaAssetId);
    if (asset.ownerClerkId !== creatorClerkId) throw new ForbiddenError("creator");

    const [existing] = await tx
      .select({ id: stepMedia.id })
      .from(stepMedia)
      .where(and(eq(stepMedia.stepId, stepId), eq(stepMedia.mediaAssetId, mediaAssetId)));
    if (existing) throw new ConflictError("media already attached to this step");

    const [{ next }] = await tx
      .select({ next: sql<number>`COALESCE(MAX(${stepMedia.orderIndex}) + 1, 0)` })
      .from(stepMedia)
      .where(eq(stepMedia.stepId, stepId));
    const orderIndex = Number(next);
    const [row] = await tx
      .insert(stepMedia)
      .values({ stepId, mediaAssetId, orderIndex })
      .returning({ id: stepMedia.id });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "step.media_attached", entityType: "step_media", entityId: row.id },
      tx,
    );
    return { id: row.id, orderIndex };
  });
}

export async function detachMedia(
  stepId: string,
  mediaAssetId: string,
  creatorClerkId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertEditableStep(stepId, creatorClerkId, tx);
    const [link] = await tx
      .select({ id: stepMedia.id, orderIndex: stepMedia.orderIndex })
      .from(stepMedia)
      .where(and(eq(stepMedia.stepId, stepId), eq(stepMedia.mediaAssetId, mediaAssetId)));
    if (!link) throw new NotFoundError("step_media", `${stepId}/${mediaAssetId}`);
    await tx.delete(stepMedia).where(eq(stepMedia.id, link.id));
    await tx
      .update(stepMedia)
      .set({ orderIndex: sql`${stepMedia.orderIndex} - 1` })
      .where(and(eq(stepMedia.stepId, stepId), gt(stepMedia.orderIndex, link.orderIndex)));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "step.media_detached", entityType: "step_media", entityId: link.id },
      tx,
    );
  });
}

export async function listStepMedia(
  stepId: string,
  creatorClerkId: string,
): Promise<Array<{ mediaAssetId: string; orderIndex: number; kind: string; r2Key: string; altText: string | null }>> {
  await assertEditableStep(stepId, creatorClerkId);
  return db
    .select({
      mediaAssetId: stepMedia.mediaAssetId,
      orderIndex: stepMedia.orderIndex,
      kind: mediaAssets.kind,
      r2Key: mediaAssets.r2Key,
      altText: mediaAssets.altText,
    })
    .from(stepMedia)
    .innerJoin(mediaAssets, eq(mediaAssets.id, stepMedia.mediaAssetId))
    .where(eq(stepMedia.stepId, stepId))
    .orderBy(asc(stepMedia.orderIndex));
}
```

> `listStepMedia` calls `assertEditableStep(stepId, creatorClerkId)` with no `tx` — it uses the default `db`. That asserts ownership+draft for the read. Acceptable: it's a read, not mutating. If a later plan needs to list media for a non-draft (published) version, relax this to an ownership-only check then.

- [ ] **Step 5: Generate the migration, run the test**

Run:
```bash
DATABASE_URL="postgresql://veil:veil@localhost:5433/veil_test?sslmode=disable" npm run db:generate
npm run test:int -- tests/integration/media/step-media.test.ts
```
Expected: migration adds `step_media` with the unique constraint + 2 FKs; test PASSES.

- [ ] **Step 6: Typecheck and commit**

Run: `npx tsc --noEmit` → clean.
```bash
git add -A
git commit -m "feat(media): attach/detach/list media on steps (ownership-checked)"
```

---

### Task 3: Per-game pricing

Add `game_pricing` and the set/get services with a commission snapshot.

**Files:**
- Modify: `src/server/db/schema.ts`
- Create: `src/server/billing/commission.ts`, `src/server/authoring/pricing.ts`
- Create migration under `src/server/db/migrations/`
- Test: `tests/integration/authoring/pricing.test.ts`

**Interfaces:**
- Consumes: `assertOwnsGame`, `recordAudit`.
- Produces:
  - `@/server/billing/commission` → `PLATFORM_COMMISSION_BPS` (number, basis points; e.g. `2000` = 20%). A code constant, snapshotted at write time; admin-configurable later.
  - Table `gamePricing` exported from `@/server/db/schema`: `id` uuid pk, `gameId` uuid not null unique → `games.id`, `priceCents` integer not null `CHECK (price_cents >= 0)`, `currency` text not null default `'EUR'`, `platformCommissionBps` integer not null, `createdAt`, `updatedAt`.
  - `@/server/authoring/pricing` →
    - `setPricing(gameId: string, creatorClerkId: string, input: { priceCents: number; currency?: string }): Promise<void>` — ownership-checked; upserts pricing (insert or update on conflict on `gameId`), snapshotting `PLATFORM_COMMISSION_BPS`. Audited (`game.pricing_set`).
    - `getPricing(gameId: string, creatorClerkId: string): Promise<{ priceCents: number; currency: string; platformCommissionBps: number } | null>` — ownership-checked read; `null` if unset.

- [ ] **Step 1: Write the failing test**

Create `tests/integration/authoring/pricing.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { setPricing, getPricing } from "@/server/authoring/pricing";
import { PLATFORM_COMMISSION_BPS } from "@/server/billing/commission";
import { ForbiddenError } from "@/server/auth/roles";

const CREATOR = "user_creator_price";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [c] = await db.insert(cities).values({ name: `Oradea ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = c.id;
});

describe("setPricing / getPricing", () => {
  it("sets, snapshots commission, and updates on repeat (upsert)", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Priced" });
    expect(await getPricing(gameId, CREATOR)).toBeNull();
    await setPricing(gameId, CREATOR, { priceCents: 1500 });
    let p = await getPricing(gameId, CREATOR);
    expect(p).toEqual({ priceCents: 1500, currency: "EUR", platformCommissionBps: PLATFORM_COMMISSION_BPS });
    await setPricing(gameId, CREATOR, { priceCents: 2000, currency: "EUR" });
    p = await getPricing(gameId, CREATOR);
    expect(p?.priceCents).toBe(2000);
  });

  it("refuses a non-owner", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Priced2" });
    await expect(setPricing(gameId, "user_x", { priceCents: 100 })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run test:int -- tests/integration/authoring/pricing.test.ts`
Expected: FAIL — modules/table not found.

- [ ] **Step 3: Add the commission constant and `gamePricing` table**

Create `src/server/billing/commission.ts`:

```ts
/** Platform commission in basis points (2000 = 20%). Snapshotted into game_pricing
 *  at write time; made admin-configurable in a later plan. */
export const PLATFORM_COMMISSION_BPS = 2000;
```

Append to `src/server/db/schema.ts`:

```ts
export const gamePricing = pgTable(
  "game_pricing",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id")
      .notNull()
      .unique()
      .references(() => games.id),
    priceCents: integer("price_cents").notNull(),
    currency: text("currency").notNull().default("EUR"),
    platformCommissionBps: integer("platform_commission_bps").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("game_pricing_price_nonneg_check", sql`${t.priceCents} >= 0`)],
);
```

- [ ] **Step 4: Implement the pricing service**

Create `src/server/authoring/pricing.ts`:

```ts
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { gamePricing } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { assertOwnsGame } from "./ownership";
import { PLATFORM_COMMISSION_BPS } from "@/server/billing/commission";

export async function setPricing(
  gameId: string,
  creatorClerkId: string,
  input: { priceCents: number; currency?: string },
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertOwnsGame(gameId, creatorClerkId, tx);
    await tx
      .insert(gamePricing)
      .values({
        gameId,
        priceCents: input.priceCents,
        currency: input.currency ?? "EUR",
        platformCommissionBps: PLATFORM_COMMISSION_BPS,
      })
      .onConflictDoUpdate({
        target: gamePricing.gameId,
        set: {
          priceCents: input.priceCents,
          currency: input.currency ?? "EUR",
          platformCommissionBps: PLATFORM_COMMISSION_BPS,
          updatedAt: new Date(),
        },
      });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "game.pricing_set", entityType: "game", entityId: gameId },
      tx,
    );
  });
}

export async function getPricing(
  gameId: string,
  creatorClerkId: string,
): Promise<{ priceCents: number; currency: string; platformCommissionBps: number } | null> {
  await assertOwnsGame(gameId, creatorClerkId);
  const [row] = await db
    .select({
      priceCents: gamePricing.priceCents,
      currency: gamePricing.currency,
      platformCommissionBps: gamePricing.platformCommissionBps,
    })
    .from(gamePricing)
    .where(eq(gamePricing.gameId, gameId));
  return row ?? null;
}
```

- [ ] **Step 5: Generate the migration, run the test**

Run:
```bash
DATABASE_URL="postgresql://veil:veil@localhost:5433/veil_test?sslmode=disable" npm run db:generate
npm run test:int -- tests/integration/authoring/pricing.test.ts
```
Expected: migration adds `game_pricing` (unique gameId, price CHECK); test PASSES.

- [ ] **Step 6: Typecheck and commit**

Run: `npx tsc --noEmit` → clean.
```bash
git add -A
git commit -m "feat(authoring): per-game pricing with commission snapshot (upsert)"
```

---

### Task 4: Bundles

Add `bundles` + `bundle_items` and creator bundle services.

**Files:**
- Modify: `src/server/db/schema.ts`
- Create: `src/server/authoring/bundles.ts`
- Create migration under `src/server/db/migrations/`
- Test: `tests/integration/authoring/bundles.test.ts`

**Interfaces:**
- Consumes: `assertOwnsGame`, `recordAudit`, `NotFoundError`, `ConflictError`, `ForbiddenError`.
- Produces:
  - Tables exported from `@/server/db/schema`:
    - `bundles`: `id` uuid pk, `creatorClerkId` text not null, `title` text not null, `priceCents` integer not null `CHECK (price_cents >= 0)`, `currency` text not null default `'EUR'`, `createdAt`, `updatedAt`.
    - `bundleItems`: `id` uuid pk, `bundleId` uuid not null → `bundles.id`, `gameId` uuid not null → `games.id`, `createdAt`, `UNIQUE(bundleId, gameId)`.
  - `@/server/authoring/bundles` →
    - `createBundle(creatorClerkId: string, input: { title: string; priceCents: number; currency?: string }): Promise<{ bundleId: string }>` — audited (`bundle.created`).
    - `addGameToBundle(bundleId: string, gameId: string, creatorClerkId: string): Promise<void>` — asserts caller owns the bundle (`assertOwnsBundle`) AND owns the game (`assertOwnsGame`); throws `ConflictError` if the game is already in the bundle. Audited (`bundle.game_added`).
    - `removeGameFromBundle(bundleId: string, gameId: string, creatorClerkId: string): Promise<void>` — bundle-owner-checked. Audited (`bundle.game_removed`).
    - `listBundlesForCreator(creatorClerkId: string): Promise<Array<{ id: string; title: string; priceCents: number; currency: string }>>`.
    - `getBundle(bundleId: string, creatorClerkId: string): Promise<{ id: string; title: string; priceCents: number; currency: string; gameIds: string[] }>` — owner-checked.
  - Internal `assertOwnsBundle(bundleId, creatorClerkId, tx?)` (in `bundles.ts`) → throws `NotFoundError`/`ForbiddenError`.

- [ ] **Step 1: Write the failing test**

Create `tests/integration/authoring/bundles.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import {
  createBundle,
  addGameToBundle,
  removeGameFromBundle,
  listBundlesForCreator,
  getBundle,
} from "@/server/authoring/bundles";
import { ConflictError } from "@/server/authoring/errors";
import { ForbiddenError } from "@/server/auth/roles";

const CREATOR = "user_creator_bundle";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [c] = await db.insert(cities).values({ name: `Arad ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = c.id;
});

describe("bundles", () => {
  it("creates a bundle, adds/removes owned games, rejects duplicates and foreign games", async () => {
    const { bundleId } = await createBundle(CREATOR, { title: "City Pack", priceCents: 5000 });
    const g1 = await createGame({ creatorClerkId: CREATOR, cityId, title: "G1" });
    const g2 = await createGame({ creatorClerkId: CREATOR, cityId, title: "G2" });
    const foreign = await createGame({ creatorClerkId: "user_other", cityId, title: "Foreign" });

    await addGameToBundle(bundleId, g1.gameId, CREATOR);
    await addGameToBundle(bundleId, g2.gameId, CREATOR);
    await expect(addGameToBundle(bundleId, g1.gameId, CREATOR)).rejects.toBeInstanceOf(ConflictError);
    await expect(addGameToBundle(bundleId, foreign.gameId, CREATOR)).rejects.toBeInstanceOf(ForbiddenError);

    let detail = await getBundle(bundleId, CREATOR);
    expect(detail.gameIds.sort()).toEqual([g1.gameId, g2.gameId].sort());

    await removeGameFromBundle(bundleId, g1.gameId, CREATOR);
    detail = await getBundle(bundleId, CREATOR);
    expect(detail.gameIds).toEqual([g2.gameId]);

    const list = await listBundlesForCreator(CREATOR);
    expect(list.some((b) => b.id === bundleId)).toBe(true);
  });

  it("refuses bundle operations from a non-owner", async () => {
    const { bundleId } = await createBundle(CREATOR, { title: "Mine", priceCents: 100 });
    await expect(getBundle(bundleId, "user_x")).rejects.toBeInstanceOf(ForbiddenError);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run test:int -- tests/integration/authoring/bundles.test.ts`
Expected: FAIL — modules/tables not found.

- [ ] **Step 3: Add the `bundles` and `bundleItems` tables**

Append to `src/server/db/schema.ts`:

```ts
export const bundles = pgTable(
  "bundles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    creatorClerkId: text("creator_clerk_id").notNull(),
    title: text("title").notNull(),
    priceCents: integer("price_cents").notNull(),
    currency: text("currency").notNull().default("EUR"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [check("bundles_price_nonneg_check", sql`${t.priceCents} >= 0`)],
);

export const bundleItems = pgTable(
  "bundle_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bundleId: uuid("bundle_id")
      .notNull()
      .references(() => bundles.id),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [unique("bundle_items_bundle_game_unique").on(t.bundleId, t.gameId)],
);
```

- [ ] **Step 4: Implement the bundles service**

Create `src/server/authoring/bundles.ts`:

```ts
import { eq, and } from "drizzle-orm";
import { db } from "@/server/db/client";
import { bundles, bundleItems } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { assertOwnsGame, type DbOrTx } from "./ownership";
import { NotFoundError, ConflictError } from "./errors";
import { ForbiddenError } from "@/server/auth/roles";

async function assertOwnsBundle(
  bundleId: string,
  creatorClerkId: string,
  tx: DbOrTx = db,
): Promise<void> {
  const [b] = await tx
    .select({ id: bundles.id, creatorClerkId: bundles.creatorClerkId })
    .from(bundles)
    .where(eq(bundles.id, bundleId));
  if (!b) throw new NotFoundError("bundle", bundleId);
  if (b.creatorClerkId !== creatorClerkId) throw new ForbiddenError("creator");
}

export async function createBundle(
  creatorClerkId: string,
  input: { title: string; priceCents: number; currency?: string },
): Promise<{ bundleId: string }> {
  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(bundles)
      .values({
        creatorClerkId,
        title: input.title,
        priceCents: input.priceCents,
        currency: input.currency ?? "EUR",
      })
      .returning({ id: bundles.id });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "bundle.created", entityType: "bundle", entityId: row.id },
      tx,
    );
    return { bundleId: row.id };
  });
}

export async function addGameToBundle(
  bundleId: string,
  gameId: string,
  creatorClerkId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertOwnsBundle(bundleId, creatorClerkId, tx);
    await assertOwnsGame(gameId, creatorClerkId, tx);
    const [existing] = await tx
      .select({ id: bundleItems.id })
      .from(bundleItems)
      .where(and(eq(bundleItems.bundleId, bundleId), eq(bundleItems.gameId, gameId)));
    if (existing) throw new ConflictError("game already in bundle");
    const [row] = await tx
      .insert(bundleItems)
      .values({ bundleId, gameId })
      .returning({ id: bundleItems.id });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "bundle.game_added", entityType: "bundle_item", entityId: row.id },
      tx,
    );
  });
}

export async function removeGameFromBundle(
  bundleId: string,
  gameId: string,
  creatorClerkId: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertOwnsBundle(bundleId, creatorClerkId, tx);
    await tx
      .delete(bundleItems)
      .where(and(eq(bundleItems.bundleId, bundleId), eq(bundleItems.gameId, gameId)));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "bundle.game_removed", entityType: "bundle", entityId: bundleId },
      tx,
    );
  });
}

export async function listBundlesForCreator(
  creatorClerkId: string,
): Promise<Array<{ id: string; title: string; priceCents: number; currency: string }>> {
  return db
    .select({ id: bundles.id, title: bundles.title, priceCents: bundles.priceCents, currency: bundles.currency })
    .from(bundles)
    .where(eq(bundles.creatorClerkId, creatorClerkId));
}

export async function getBundle(
  bundleId: string,
  creatorClerkId: string,
): Promise<{ id: string; title: string; priceCents: number; currency: string; gameIds: string[] }> {
  await assertOwnsBundle(bundleId, creatorClerkId);
  const [b] = await db
    .select({ id: bundles.id, title: bundles.title, priceCents: bundles.priceCents, currency: bundles.currency })
    .from(bundles)
    .where(eq(bundles.id, bundleId));
  if (!b) throw new NotFoundError("bundle", bundleId);
  const items = await db.select({ gameId: bundleItems.gameId }).from(bundleItems).where(eq(bundleItems.bundleId, bundleId));
  return { ...b, gameIds: items.map((i) => i.gameId) };
}
```

- [ ] **Step 5: Generate the migration, run the test**

Run:
```bash
DATABASE_URL="postgresql://veil:veil@localhost:5433/veil_test?sslmode=disable" npm run db:generate
npm run test:int -- tests/integration/authoring/bundles.test.ts
```
Expected: migration adds `bundles` + `bundle_items` (price CHECK, unique pair, FKs); test PASSES.

- [ ] **Step 6: Full suites, typecheck, commit**

Run: `npm run test:int && npm test && npx tsc --noEmit`
Expected: all green; tsc clean.
```bash
git add -A
git commit -m "feat(authoring): creator bundles (create + add/remove games + read)"
```

---

## Deferred to later plans (not in this plan)

- **Charging / payouts:** pricing and commission here are stored numbers only. Stripe checkout, application-fee splits, and Connect payouts are the **Payouts** plan (Stage 4).
- **Media lifecycle:** orphan-media GC (assets never attached/confirmed), virus/type scanning of uploaded bytes, and serving via a public CDN base URL are later hardening — `media_assets.status` already distinguishes `pending`/`ready` to support a cleanup job.
- **Clear-optional-field contracts** (from Plan 2): still applies — Plan 3's editor will need `| null` patch props to clear geofence/narrative/etc.; the empty-patch `hasDefinedKeys` guard is the small cleanup to add alongside.
- **Bundle pricing validation** (e.g. bundle price vs. sum of member prices) and cross-creator bundles are out of scope; bundles are single-creator here.
- **The Mapbox authoring UI** consuming all of Plans 2 + 2b → **Plan 3** (designed with the visual companion).

---

## Self-Review

**Spec coverage (design §4 + §5 authoring, media/pricing slice):**
- `media_assets` table + presigned upload + confirm (CRE-01 media; §4 media_assets) → Task 1. ✅
- Step media attachment with alt-text/accessibility (NFR-07) → Tasks 1–2 (image alt-text required). ✅
- `game_pricing` per-game price + platform commission snapshot (CRE-03; §4) → Task 3. ✅
- `bundles`/`bundle_items` + bundle CRUD (CRE-03; §4) → Task 4. ✅
- Ownership re-checked server-side on every mutation; audit in-transaction (§7) → all tasks via `assertOwnsGame`/`assertEditableStep`/`assertOwnsBundle` + `recordAudit`. ✅
- DB-level integrity: CHECK (kind/status/price≥0), FKs, UNIQUE (r2Key, step+asset, bundle+game, gameId) → all tasks. ✅
- Lazy R2 client so import never needs credentials (Foundation lesson) → Task 1. ✅
- Charging/payouts explicitly deferred to Stage 4. ✅

**Placeholder scan:** No TBD / "add validation" / "similar to Task N". Every code step is complete; every run step shows command + expected result. ✅

**Type consistency:** `creatorClerkId`/`ownerClerkId: string` uniform. `createMediaUpload` returns `{ assetId, key, uploadUrl }`; `attachMedia` consumes `assetId` as `mediaAssetId`. `assertEditableStep` (from Plan 2 `steps.ts`) reused in `step-media.ts`. `assertOwnsGame(gameId, creator, tx?)` reused in `pricing.ts` + `bundles.ts`. `DbOrTx` imported from `@/server/authoring/ownership` for `assertOwnsBundle`'s tx param. `PLATFORM_COMMISSION_BPS` defined in Task 3, asserted in its test. All new tables exported from the single `schema.ts` and imported unchanged across tasks. ✅
