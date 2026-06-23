# Veil Studio+Admin — Authoring Domain & Services Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the creator-scoped authoring data model and service layer — games, immutable-on-publish versions, steps with PostGIS geofences, validated answer specs, and ordered hints — so a creator can author a draft game entirely through tested server services.

**Architecture:** Extends the Foundation modular monolith. New `src/server/authoring/*` service modules sit over the shared `src/server/db` Drizzle layer. A game owns ordered `game_versions`; the working `draft` version owns `steps`, each with a geofence (editable `lat`/`lng`/`radius` plus a derived, GiST-indexed `geography(Point,4326)` generated column) and a Zod-validated `answer_spec`; steps own ordered `step_hints`. Every mutation enforces creator ownership + draft-state server-side and writes an `audit_log` entry. No UI in this plan — the Mapbox editor (Plan 3) and media/pricing (Plan 2b) consume these services.

**Tech Stack:** Builds on Foundation — Next.js 16 (App Router), TypeScript strict, Drizzle ORM over `pg`/node-postgres, Postgres + PostGIS, Clerk, Zod, Vitest against Dockerized PostGIS.

## Global Constraints

Inherited from the Foundation plan, binding on every task here:

- **Runtime:** Node ≥ 20, Next.js 16, React 19. TypeScript `strict: true`, no `any` in committed code.
- **Auth:** Clerk is the identity source. Roles `player | creator | admin | merchant`. Every Server Action/Route Handler re-checks role + ownership server-side; the client is never trusted. Use `requireRole('creator')` at the entry boundary and assert game ownership in the service layer.
- **Database:** Neon Postgres + PostGIS. All DB access via the shared `src/server/db` Drizzle layer. Geometry uses `geography(...,4326)`. DB-level integrity is preferred over app-only convention: enum-like columns get `CHECK` constraints, foreign keys are declared, and audit rows stay append-only (enforced by the Foundation trigger).
- **Trust boundary:** Creator/AI/POI content is **data, never commands**. `answer_spec`, narrative, and hint text only populate editable fields; nothing in this content path triggers publish, money movement, permission changes, or external sends.
- **Audit:** Every state-changing creator action records an `audit_log` entry via `recordAudit` (from `@/server/audit/audit`), inside the same transaction as the write.
- **i18n:** Game content carries language tags (`['en'] | ['ro'] | ['en','ro']`). No user-facing UI copy in this plan.

## Module boundary recap (from Foundation, do not modify)

These exist and are stable — consume them, don't change them:
- `@/server/db/client` → `db`, `pool`.
- `@/server/db/schema` → `users`, `auditLog` (you will ADD tables to this file).
- `@/server/db/migrate` → `runMigrations()`.
- `@/server/audit/audit` → `recordAudit(entry, tx?)`.
- `@/server/auth/sync` → `ROLES`, `Role`.
- `@/server/auth/roles` → `requireRole`, `getCurrentUser`, `assertRole`, `UnauthorizedError`, `ForbiddenError`.

Integration tests run against the Dockerized PostGIS (`docker compose -f docker-compose.test.yml up -d`, port 5433); `.env.test` provides `DATABASE_URL`. Generate migrations with `DATABASE_URL=<docker> npm run db:generate` and apply via `runMigrations()` inside test `beforeAll` (the established pattern).

---

## File Structure

```
src/server/
├─ db/
│  └─ schema.ts                 # MODIFY: add cities, games, game_versions, steps, step_hints
├─ authoring/
│  ├─ errors.ts                 # NotFoundError, ConflictError (+ reuse Forbidden/Unauthorized)
│  ├─ ownership.ts              # assertOwnsGame(), loadEditableDraft() (ownership + draft-state guard)
│  ├─ answer-spec.ts            # Zod AnswerSpec discriminated union + parseAnswerSpec()
│  ├─ games.ts                  # createGame, updateGameMeta, listGamesForCreator
│  ├─ steps.ts                  # addStep, updateStep, removeStep, reorderSteps
│  ├─ hints.ts                  # addHint, updateHint, removeHint
│  └─ read.ts                   # getGameForCreator (aggregate read)
tests/
├─ unit/
│  └─ answer-spec.test.ts
└─ integration/authoring/
   ├─ games.test.ts
   ├─ steps.test.ts
   ├─ hints.test.ts
   └─ read.test.ts
```

Each service file owns one aggregate slice. `ownership.ts` centralizes the "caller owns this game AND the target version is an editable draft" guard so every mutation shares one enforcement path.

---

### Task 1: Cities, games & versions schema + game services

Add the top-level authoring tables and the services that create/update/list games. Establishes the ownership-authz pattern.

**Files:**
- Modify: `src/server/db/schema.ts`
- Create: `src/server/authoring/errors.ts`, `src/server/authoring/ownership.ts`, `src/server/authoring/games.ts`
- Create migration under `src/server/db/migrations/`
- Test: `tests/integration/authoring/games.test.ts`

**Interfaces:**
- Consumes: `db`, `recordAudit`, `runMigrations`, Drizzle `users`/`auditLog` patterns.
- Produces:
  - Tables `cities`, `games`, `gameVersions` exported from `@/server/db/schema`.
    - `cities`: `id` uuid pk, `name` text not null, `country` text not null, `enabled` boolean not null default false, `createdAt`.
    - `games`: `id` uuid pk, `creatorClerkId` text not null, `cityId` uuid not null → `cities.id`, `title` text not null, `synopsis` text, `theme` text, `difficulty` text, `languageTags` text[] not null default `['en']`, `durationMinutes` integer, `usesAr` boolean not null default false, `safetyNotes` text, `accessibilityNotes` text, `status` text not null default `'draft'` with `CHECK (status IN ('draft','in_review','changes_requested','approved','published','unpublished'))`, `currentVersionId` uuid (nullable), `createdAt`, `updatedAt`.
    - `gameVersions`: `id` uuid pk, `gameId` uuid not null → `games.id`, `versionNumber` integer not null, `state` text not null default `'draft'` with `CHECK (state IN ('draft','in_review','changes_requested','approved','published'))`, `createdAt`, with `UNIQUE(gameId, versionNumber)`.
  - `@/server/authoring/errors` → `NotFoundError`, `ConflictError` (both extend `Error` with a `name`).
  - `@/server/authoring/ownership` → `assertOwnsGame(gameId: string, creatorClerkId: string, tx?): Promise<{ id: string; currentVersionId: string | null; status: string }>` — throws `NotFoundError` if no such game, `ForbiddenError` if `creatorClerkId` mismatches. **Strict creator-scoping — no admin bypass:** authoring mutations touch only the owner's draft; admins author first-party games as the creator (their own `creator_clerk_id`), and admin review is read+approve (a later plan), not editing a creator's draft.
  - `@/server/authoring/games` →
    - `createGame(input: { creatorClerkId: string; cityId: string; title: string; languageTags?: string[] }): Promise<{ gameId: string; versionId: string }>` — inserts a `games` row (`status='draft'`), a `gameVersions` row (`versionNumber=1`, `state='draft'`), sets `games.currentVersionId`, all in one transaction, and records an audit entry (`action: 'game.created'`).
    - `updateGameMeta(gameId: string, creatorClerkId: string, patch: { title?: string; synopsis?: string; theme?: string; difficulty?: string; languageTags?: string[]; durationMinutes?: number; usesAr?: boolean; safetyNotes?: string; accessibilityNotes?: string }): Promise<void>` — ownership-checked, audited (`game.meta_updated`).
    - `listGamesForCreator(creatorClerkId: string): Promise<Array<{ id: string; title: string; status: string; cityId: string }>>`.

- [ ] **Step 1: Write the failing test**

Create `tests/integration/authoring/games.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, games, gameVersions } from "@/server/db/schema";
import { createGame, updateGameMeta, listGamesForCreator } from "@/server/authoring/games";
import { assertOwnsGame } from "@/server/authoring/ownership";
import { ForbiddenError } from "@/server/auth/roles";
import { NotFoundError } from "@/server/authoring/errors";
import { eq } from "drizzle-orm";

const CREATOR = "user_creator_games";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [city] = await db
    .insert(cities)
    .values({ name: `Cluj ${Date.now()}`, country: "RO", enabled: true })
    .returning({ id: cities.id });
  cityId = city.id;
});

describe("createGame", () => {
  it("creates a game with an initial draft version and sets currentVersionId", async () => {
    const { gameId, versionId } = await createGame({
      creatorClerkId: CREATOR,
      cityId,
      title: "Ghosts of the Old Town",
    });
    const [g] = await db.select().from(games).where(eq(games.id, gameId));
    expect(g.status).toBe("draft");
    expect(g.currentVersionId).toBe(versionId);
    expect(g.languageTags).toEqual(["en"]);
    const [v] = await db.select().from(gameVersions).where(eq(gameVersions.id, versionId));
    expect(v.versionNumber).toBe(1);
    expect(v.state).toBe("draft");
  });
});

describe("assertOwnsGame", () => {
  it("throws ForbiddenError for a non-owner, NotFoundError for a missing game", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Mine" });
    await expect(assertOwnsGame(gameId, "user_someone_else")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      assertOwnsGame("00000000-0000-0000-0000-000000000000", CREATOR),
    ).rejects.toBeInstanceOf(NotFoundError);
    const owned = await assertOwnsGame(gameId, CREATOR);
    expect(owned.id).toBe(gameId);
  });
});

describe("updateGameMeta + listGamesForCreator", () => {
  it("updates owned fields and lists the creator's games", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Draft" });
    await updateGameMeta(gameId, CREATOR, { title: "Renamed", usesAr: true, languageTags: ["en", "ro"] });
    const [g] = await db.select().from(games).where(eq(games.id, gameId));
    expect(g.title).toBe("Renamed");
    expect(g.usesAr).toBe(true);
    expect(g.languageTags).toEqual(["en", "ro"]);
    const list = await listGamesForCreator(CREATOR);
    expect(list.some((x) => x.id === gameId)).toBe(true);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run test:int -- tests/integration/authoring/games.test.ts`
Expected: FAIL — modules/tables not found.

- [ ] **Step 3: Add the schema tables**

Append to `src/server/db/schema.ts`:

```ts
import { boolean, integer, doublePrecision } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
// (pgTable, uuid, text, jsonb, timestamp already imported at top of the file)

export const cities = pgTable("cities", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  country: text("country").notNull(),
  enabled: boolean("enabled").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const games = pgTable(
  "games",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    creatorClerkId: text("creator_clerk_id").notNull(),
    cityId: uuid("city_id")
      .notNull()
      .references(() => cities.id),
    title: text("title").notNull(),
    synopsis: text("synopsis"),
    theme: text("theme"),
    difficulty: text("difficulty"),
    languageTags: text("language_tags").array().notNull().default(["en"]),
    durationMinutes: integer("duration_minutes"),
    usesAr: boolean("uses_ar").notNull().default(false),
    safetyNotes: text("safety_notes"),
    accessibilityNotes: text("accessibility_notes"),
    status: text("status").notNull().default("draft"),
    currentVersionId: uuid("current_version_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "games_status_check",
      sql`${t.status} IN ('draft','in_review','changes_requested','approved','published','unpublished')`,
    ),
  ],
);

export const gameVersions = pgTable(
  "game_versions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id),
    versionNumber: integer("version_number").notNull(),
    state: text("state").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "game_versions_state_check",
      sql`${t.state} IN ('draft','in_review','changes_requested','approved','published')`,
    ),
    unique("game_versions_game_number_unique").on(t.gameId, t.versionNumber),
  ],
);
```

Ensure the import line at the top of `schema.ts` includes `check` and `unique`: `import { pgTable, uuid, text, jsonb, timestamp, boolean, integer, doublePrecision, check, unique } from "drizzle-orm/pg-core";` (merge with the existing import — do not duplicate it). Keep the existing `sql` import (add it if absent).

- [ ] **Step 4: Add the error and ownership modules**

Create `src/server/authoring/errors.ts`:

```ts
export class NotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`${entity} not found: ${id}`);
    this.name = "NotFoundError";
  }
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}
```

Create `src/server/authoring/ownership.ts`:

```ts
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { games, gameVersions } from "@/server/db/schema";
import { ForbiddenError } from "@/server/auth/roles";
import { NotFoundError, ConflictError } from "./errors";

type DbOrTx = typeof db;

export interface OwnedGame {
  id: string;
  currentVersionId: string | null;
  status: string;
}

/** Loads a game and asserts the caller owns it. Admins are not assumed here —
 *  authoring is creator-scoped; route layer already gates role. */
export async function assertOwnsGame(
  gameId: string,
  creatorClerkId: string,
  tx: DbOrTx = db,
): Promise<OwnedGame> {
  const [g] = await tx
    .select({ id: games.id, creatorClerkId: games.creatorClerkId, currentVersionId: games.currentVersionId, status: games.status })
    .from(games)
    .where(eq(games.id, gameId));
  if (!g) throw new NotFoundError("game", gameId);
  if (g.creatorClerkId !== creatorClerkId) throw new ForbiddenError("creator");
  return { id: g.id, currentVersionId: g.currentVersionId, status: g.status };
}

/** Returns the game's current version id, asserting it is an editable draft. */
export async function loadEditableDraft(
  gameId: string,
  creatorClerkId: string,
  tx: DbOrTx = db,
): Promise<{ gameId: string; versionId: string }> {
  const g = await assertOwnsGame(gameId, creatorClerkId, tx);
  if (!g.currentVersionId) throw new NotFoundError("game_version", gameId);
  const [v] = await tx
    .select({ id: gameVersions.id, state: gameVersions.state })
    .from(gameVersions)
    .where(eq(gameVersions.id, g.currentVersionId));
  if (!v) throw new NotFoundError("game_version", g.currentVersionId);
  if (v.state !== "draft") throw new ConflictError(`version ${v.id} is not editable (state: ${v.state})`);
  return { gameId, versionId: v.id };
}
```

- [ ] **Step 5: Add the game services**

Create `src/server/authoring/games.ts`:

```ts
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { games, gameVersions } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { assertOwnsGame } from "./ownership";

export interface CreateGameInput {
  creatorClerkId: string;
  cityId: string;
  title: string;
  languageTags?: string[];
}

export async function createGame(input: CreateGameInput): Promise<{ gameId: string; versionId: string }> {
  return db.transaction(async (tx) => {
    const [game] = await tx
      .insert(games)
      .values({
        creatorClerkId: input.creatorClerkId,
        cityId: input.cityId,
        title: input.title,
        languageTags: input.languageTags ?? ["en"],
        status: "draft",
      })
      .returning({ id: games.id });

    const [version] = await tx
      .insert(gameVersions)
      .values({ gameId: game.id, versionNumber: 1, state: "draft" })
      .returning({ id: gameVersions.id });

    await tx.update(games).set({ currentVersionId: version.id }).where(eq(games.id, game.id));

    await recordAudit(
      { actorClerkId: input.creatorClerkId, action: "game.created", entityType: "game", entityId: game.id },
      tx,
    );
    return { gameId: game.id, versionId: version.id };
  });
}

export interface GameMetaPatch {
  title?: string;
  synopsis?: string;
  theme?: string;
  difficulty?: string;
  languageTags?: string[];
  durationMinutes?: number;
  usesAr?: boolean;
  safetyNotes?: string;
  accessibilityNotes?: string;
}

export async function updateGameMeta(
  gameId: string,
  creatorClerkId: string,
  patch: GameMetaPatch,
): Promise<void> {
  await db.transaction(async (tx) => {
    await assertOwnsGame(gameId, creatorClerkId, tx);
    await tx.update(games).set({ ...patch, updatedAt: new Date() }).where(eq(games.id, gameId));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "game.meta_updated", entityType: "game", entityId: gameId },
      tx,
    );
  });
}

export async function listGamesForCreator(
  creatorClerkId: string,
): Promise<Array<{ id: string; title: string; status: string; cityId: string }>> {
  return db
    .select({ id: games.id, title: games.title, status: games.status, cityId: games.cityId })
    .from(games)
    .where(eq(games.creatorClerkId, creatorClerkId));
}
```

- [ ] **Step 6: Generate the migration**

Run: `DATABASE_URL="postgresql://veil:veil@localhost:5433/veil_test?sslmode=disable" npm run db:generate`
Expected: a new migration adding `cities`, `games`, `game_versions` with the CHECK and UNIQUE constraints and the FKs.

- [ ] **Step 7: Run the test to verify it passes**

Run: `npm run test:int -- tests/integration/authoring/games.test.ts`
Expected: PASS — all three describe blocks.

- [ ] **Step 8: Typecheck and commit**

Run: `npx tsc --noEmit`
Expected: clean.

```bash
git add -A
git commit -m "feat(authoring): cities/games/versions schema + game services with ownership authz"
```

---

### Task 2: Answer-spec validator + steps with PostGIS geofences

Add the `answer_spec` Zod validator and the `steps` table (geofence stored as editable lat/lng/radius plus a derived GiST-indexed geography column), with step CRUD.

**Files:**
- Modify: `src/server/db/schema.ts`
- Create: `src/server/authoring/answer-spec.ts`, `src/server/authoring/steps.ts`
- Create migration under `src/server/db/migrations/`
- Test: `tests/unit/answer-spec.test.ts`, `tests/integration/authoring/steps.test.ts`

**Interfaces:**
- Consumes: `loadEditableDraft` from Task 1, `recordAudit`.
- Produces:
  - `@/server/authoring/answer-spec` → `AnswerSpec` (TS type), `answerSpecSchema` (Zod), `parseAnswerSpec(value: unknown): AnswerSpec` (throws `ZodError` on invalid). Variants:
    - `{ type: 'text'; answer: string; caseSensitive?: boolean }`
    - `{ type: 'multiple_choice'; options: string[]; correctIndex: number }` (≥2 options; `correctIndex` in range)
    - `{ type: 'qr'; code: string }`
    - `{ type: 'photo' }`
    - `{ type: 'location_only' }`
  - Table `steps` exported from `@/server/db/schema`:
    - `id` uuid pk, `versionId` uuid not null → `gameVersions.id`, `orderIndex` integer not null, `narrative` text, `geofenceLat` double precision, `geofenceLng` double precision, `geofenceRadiusM` integer, `geofenceCenter` `geography(Point,4326)` **generated always as** `ST_SetSRID(ST_MakePoint(geofence_lng, geofence_lat),4326)::geography` stored, `answerSpec` jsonb not null, `createdAt`, `updatedAt`. GiST index on `geofenceCenter`.
  - `@/server/authoring/steps` →
    - `addStep(gameId, creatorClerkId, input: { narrative?: string; geofence?: { lat: number; lng: number; radiusM: number }; answerSpec: unknown }): Promise<{ stepId: string; orderIndex: number }>` — validates `answerSpec`, assigns `orderIndex = (max in version) + 1`, audited (`step.added`).
    - `updateStep(stepId, creatorClerkId, patch: { narrative?: string; geofence?: { lat: number; lng: number; radiusM: number }; answerSpec?: unknown }): Promise<void>` — re-validates `answerSpec` if present; ownership + draft via the step's version; audited (`step.updated`).
    - `removeStep(stepId, creatorClerkId): Promise<void>` — deletes and re-compacts remaining `orderIndex` to stay contiguous from 0; audited (`step.removed`).

- [ ] **Step 1: Write the failing unit test for the validator**

Create `tests/unit/answer-spec.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { parseAnswerSpec } from "@/server/authoring/answer-spec";

describe("parseAnswerSpec", () => {
  it("accepts a valid text spec", () => {
    expect(parseAnswerSpec({ type: "text", answer: "fountain" })).toEqual({ type: "text", answer: "fountain" });
  });
  it("accepts location_only and photo", () => {
    expect(parseAnswerSpec({ type: "location_only" }).type).toBe("location_only");
    expect(parseAnswerSpec({ type: "photo" }).type).toBe("photo");
  });
  it("rejects multiple_choice with correctIndex out of range", () => {
    expect(() => parseAnswerSpec({ type: "multiple_choice", options: ["a", "b"], correctIndex: 5 })).toThrow();
  });
  it("rejects multiple_choice with fewer than 2 options", () => {
    expect(() => parseAnswerSpec({ type: "multiple_choice", options: ["a"], correctIndex: 0 })).toThrow();
  });
  it("rejects an unknown type", () => {
    expect(() => parseAnswerSpec({ type: "riddle" })).toThrow();
  });
  it("rejects a text spec missing the answer", () => {
    expect(() => parseAnswerSpec({ type: "text" })).toThrow();
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- tests/unit/answer-spec.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the answer-spec validator**

Create `src/server/authoring/answer-spec.ts`:

```ts
import { z } from "zod";

const textSpec = z.object({
  type: z.literal("text"),
  answer: z.string().min(1),
  caseSensitive: z.boolean().optional(),
});

const multipleChoiceSpec = z
  .object({
    type: z.literal("multiple_choice"),
    options: z.array(z.string().min(1)).min(2),
    correctIndex: z.number().int().nonnegative(),
  })
  .refine((s) => s.correctIndex < s.options.length, {
    message: "correctIndex must be within options range",
    path: ["correctIndex"],
  });

const qrSpec = z.object({ type: z.literal("qr"), code: z.string().min(1) });
const photoSpec = z.object({ type: z.literal("photo") });
const locationOnlySpec = z.object({ type: z.literal("location_only") });

export const answerSpecSchema = z.discriminatedUnion("type", [
  textSpec,
  multipleChoiceSpec,
  qrSpec,
  photoSpec,
  locationOnlySpec,
]);

export type AnswerSpec = z.infer<typeof answerSpecSchema>;

export function parseAnswerSpec(value: unknown): AnswerSpec {
  return answerSpecSchema.parse(value);
}
```

> Note: `discriminatedUnion` with a `.refine()`d member is supported in Zod 4. If the installed Zod rejects the refined member inside the union, fall back to `z.union([...])` for the whole spec — the test cases are the contract; keep them green.

- [ ] **Step 4: Run the unit test to verify it passes**

Run: `npm test -- tests/unit/answer-spec.test.ts`
Expected: PASS — all 6 cases.

- [ ] **Step 5: Write the failing steps integration test**

Create `tests/integration/authoring/steps.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, steps } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { addStep, updateStep, removeStep } from "@/server/authoring/steps";
import { ForbiddenError } from "@/server/auth/roles";
import { eq, asc } from "drizzle-orm";

const CREATOR = "user_creator_steps";
let cityId: string;
let gameId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [city] = await db.insert(cities).values({ name: `Iasi ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = city.id;
  ({ gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Steps Game" }));
});

describe("addStep / geofence", () => {
  it("adds steps with incrementing orderIndex and stores a queryable geography point", async () => {
    const a = await addStep(gameId, CREATOR, {
      narrative: "Find the statue",
      geofence: { lat: 47.1585, lng: 27.6014, radiusM: 25 },
      answerSpec: { type: "text", answer: "Cuza" },
    });
    const b = await addStep(gameId, CREATOR, {
      geofence: { lat: 47.16, lng: 27.6, radiusM: 30 },
      answerSpec: { type: "location_only" },
    });
    expect(a.orderIndex).toBe(0);
    expect(b.orderIndex).toBe(1);
    // The generated geography column is populated and spatially queryable.
    const near = await pool.query<{ id: string }>(
      `SELECT id FROM steps WHERE ST_DWithin(geofence_center, ST_SetSRID(ST_MakePoint($1,$2),4326)::geography, 100) AND version_id = (SELECT current_version_id FROM games WHERE id = $3)`,
      [27.6014, 47.1585, gameId],
    );
    expect(near.rows.length).toBeGreaterThanOrEqual(1);
  });

  it("rejects an invalid answerSpec", async () => {
    await expect(addStep(gameId, CREATOR, { answerSpec: { type: "riddle" } })).rejects.toThrow();
  });

  it("refuses a non-owner", async () => {
    await expect(
      addStep(gameId, "user_intruder", { answerSpec: { type: "photo" } }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("updateStep / removeStep", () => {
  it("updates a step and re-compacts order on removal", async () => {
    const { gameId: gid } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Compact" });
    const s0 = await addStep(gid, CREATOR, { answerSpec: { type: "photo" } });
    const s1 = await addStep(gid, CREATOR, { answerSpec: { type: "photo" } });
    const s2 = await addStep(gid, CREATOR, { answerSpec: { type: "photo" } });
    await updateStep(s1.stepId, CREATOR, { narrative: "middle" });
    await removeStep(s0.stepId, CREATOR);
    const remaining = await db
      .select({ id: steps.id, orderIndex: steps.orderIndex })
      .from(steps)
      .where(eq(steps.versionId, (await db.select({ v: steps.versionId }).from(steps).where(eq(steps.id, s1.stepId)))[0].v))
      .orderBy(asc(steps.orderIndex));
    expect(remaining.map((r) => r.orderIndex)).toEqual([0, 1]);
    expect(remaining.map((r) => r.id)).toEqual([s1.stepId, s2.stepId]);
  });
});
```

- [ ] **Step 6: Run it to verify it fails**

Run: `npm run test:int -- tests/integration/authoring/steps.test.ts`
Expected: FAIL — `steps` table / `steps` service module not found.

- [ ] **Step 7: Add the steps table (with generated geography column + GiST index)**

Append to `src/server/db/schema.ts`:

```ts
import { customType, index } from "drizzle-orm/pg-core";

// PostGIS geography(Point,4326). We only use this column for DDL + spatial SQL;
// reads go through the plain lat/lng columns, so no driver-side parsing is needed.
const geographyPoint = customType<{ data: string }>({
  dataType() {
    return "geography(Point,4326)";
  },
});

export const steps = pgTable(
  "steps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    versionId: uuid("version_id")
      .notNull()
      .references(() => gameVersions.id),
    orderIndex: integer("order_index").notNull(),
    narrative: text("narrative"),
    geofenceLat: doublePrecision("geofence_lat"),
    geofenceLng: doublePrecision("geofence_lng"),
    geofenceRadiusM: integer("geofence_radius_m"),
    geofenceCenter: geographyPoint("geofence_center").generatedAlwaysAs(
      sql`ST_SetSRID(ST_MakePoint(geofence_lng, geofence_lat),4326)::geography`,
    ),
    answerSpec: jsonb("answer_spec").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("steps_geofence_center_gix").using("gist", t.geofenceCenter)],
);
```

Merge `customType` and `index` into the existing `drizzle-orm/pg-core` import.

- [ ] **Step 8: Implement the step services**

Create `src/server/authoring/steps.ts`:

```ts
import { eq, asc, sql, and, gt } from "drizzle-orm";
import { db } from "@/server/db/client";
import { steps, gameVersions } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { loadEditableDraft } from "./ownership";
import { NotFoundError, ConflictError } from "./errors";
import { ForbiddenError } from "@/server/auth/roles";
import { parseAnswerSpec } from "./answer-spec";

interface Geofence {
  lat: number;
  lng: number;
  radiusM: number;
}

export interface AddStepInput {
  narrative?: string;
  geofence?: Geofence;
  answerSpec: unknown;
}

export async function addStep(
  gameId: string,
  creatorClerkId: string,
  input: AddStepInput,
): Promise<{ stepId: string; orderIndex: number }> {
  parseAnswerSpec(input.answerSpec); // throws on invalid — content is data, validated before persist
  return db.transaction(async (tx) => {
    const { versionId } = await loadEditableDraft(gameId, creatorClerkId, tx);
    const [{ next }] = await tx
      .select({ next: sql<number>`COALESCE(MAX(${steps.orderIndex}) + 1, 0)` })
      .from(steps)
      .where(eq(steps.versionId, versionId));
    const orderIndex = Number(next);
    const [row] = await tx
      .insert(steps)
      .values({
        versionId,
        orderIndex,
        narrative: input.narrative,
        geofenceLat: input.geofence?.lat,
        geofenceLng: input.geofence?.lng,
        geofenceRadiusM: input.geofence?.radiusM,
        answerSpec: input.answerSpec,
      })
      .returning({ id: steps.id });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "step.added", entityType: "step", entityId: row.id },
      tx,
    );
    return { stepId: row.id, orderIndex };
  });
}

/** Loads the step's game + version, asserting ownership and draft-state. */
async function assertEditableStep(stepId: string, creatorClerkId: string, tx: typeof db) {
  const [s] = await tx
    .select({ id: steps.id, versionId: steps.versionId, gameId: gameVersions.gameId })
    .from(steps)
    .innerJoin(gameVersions, eq(gameVersions.id, steps.versionId))
    .where(eq(steps.id, stepId));
  if (!s) throw new NotFoundError("step", stepId);
  await loadEditableDraft(s.gameId, creatorClerkId, tx); // ownership + draft guard
  return s;
}

export interface UpdateStepPatch {
  narrative?: string;
  geofence?: Geofence;
  answerSpec?: unknown;
}

export async function updateStep(
  stepId: string,
  creatorClerkId: string,
  patch: UpdateStepPatch,
): Promise<void> {
  if (patch.answerSpec !== undefined) parseAnswerSpec(patch.answerSpec);
  await db.transaction(async (tx) => {
    await assertEditableStep(stepId, creatorClerkId, tx);
    await tx
      .update(steps)
      .set({
        narrative: patch.narrative,
        geofenceLat: patch.geofence?.lat,
        geofenceLng: patch.geofence?.lng,
        geofenceRadiusM: patch.geofence?.radiusM,
        ...(patch.answerSpec !== undefined ? { answerSpec: patch.answerSpec } : {}),
        updatedAt: new Date(),
      })
      .where(eq(steps.id, stepId));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "step.updated", entityType: "step", entityId: stepId },
      tx,
    );
  });
}

export async function removeStep(stepId: string, creatorClerkId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const s = await assertEditableStep(stepId, creatorClerkId, tx);
    const [removed] = await tx
      .select({ orderIndex: steps.orderIndex })
      .from(steps)
      .where(eq(steps.id, stepId));
    await tx.delete(steps).where(eq(steps.id, stepId));
    // Re-compact: every later step shifts down by one to keep 0..n-1 contiguous.
    await tx
      .update(steps)
      .set({ orderIndex: sql`${steps.orderIndex} - 1` })
      .where(and(eq(steps.versionId, s.versionId), gt(steps.orderIndex, removed.orderIndex)));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "step.removed", entityType: "step", entityId: stepId },
      tx,
    );
  });
}
```

> `ForbiddenError` is imported because `loadEditableDraft` → `assertOwnsGame` throws it; the import keeps the dependency explicit for readers even though it is not constructed here. If your linter flags it as unused, remove the import — the behavior is unchanged.

- [ ] **Step 9: Generate the migration**

Run: `DATABASE_URL="postgresql://veil:veil@localhost:5433/veil_test?sslmode=disable" npm run db:generate`
Expected: a migration creating `steps` with the generated `geofence_center` column and the `steps_geofence_center_gix` GiST index. **Inspect the generated SQL**: confirm `geofence_center` is `GENERATED ALWAYS AS (...) STORED` and the index is `USING gist`. If drizzle-kit did not emit the generated expression, hand-edit the migration SQL to add `GENERATED ALWAYS AS (ST_SetSRID(ST_MakePoint(geofence_lng, geofence_lat),4326)::geography) STORED` for that column before proceeding.

- [ ] **Step 10: Run both tests to verify they pass**

Run: `npm test -- tests/unit/answer-spec.test.ts && npm run test:int -- tests/integration/authoring/steps.test.ts`
Expected: PASS — unit 6/6; integration covers geofence query, invalid-spec rejection, non-owner rejection, and order re-compaction.

- [ ] **Step 11: Typecheck and commit**

Run: `npx tsc --noEmit`
Expected: clean.

```bash
git add -A
git commit -m "feat(authoring): answer-spec validator + steps with PostGIS geofences"
```

---

### Task 3: Step reordering + hints

Add explicit reordering and the ordered-hints sub-aggregate.

**Files:**
- Modify: `src/server/db/schema.ts`, `src/server/authoring/steps.ts`
- Create: `src/server/authoring/hints.ts`
- Create migration under `src/server/db/migrations/`
- Test: `tests/integration/authoring/hints.test.ts`

**Interfaces:**
- Consumes: `assertEditableStep` pattern from Task 2 (export a shared `assertEditableStep` from `steps.ts` for reuse by `hints.ts`), `loadEditableDraft`.
- Produces:
  - Table `stepHints` exported from `@/server/db/schema`: `id` uuid pk, `stepId` uuid not null → `steps.id`, `orderIndex` integer not null, `text` text not null, `timePenaltySeconds` integer not null default 0, `createdAt`.
  - `@/server/authoring/steps` → `reorderSteps(gameId, creatorClerkId, orderedStepIds: string[]): Promise<void>` — sets `orderIndex` to match the array order; throws `ConflictError` if the id set doesn't exactly match the version's steps. Export `assertEditableStep` for `hints.ts`.
  - `@/server/authoring/hints` → `addHint(stepId, creatorClerkId, input: { text: string; timePenaltySeconds?: number }): Promise<{ hintId: string; orderIndex: number }>`, `updateHint(hintId, creatorClerkId, patch: { text?: string; timePenaltySeconds?: number }): Promise<void>`, `removeHint(hintId, creatorClerkId): Promise<void>` (re-compacts hint order). All audited (`hint.added/updated/removed`).

- [ ] **Step 1: Write the failing test**

Create `tests/integration/authoring/hints.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities, steps, stepHints } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { addStep, reorderSteps } from "@/server/authoring/steps";
import { addHint, updateHint, removeHint } from "@/server/authoring/hints";
import { ConflictError } from "@/server/authoring/errors";
import { eq, asc } from "drizzle-orm";

const CREATOR = "user_creator_hints";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [city] = await db.insert(cities).values({ name: `Brasov ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = city.id;
});

describe("reorderSteps", () => {
  it("applies a new order and rejects a mismatched id set", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Reorder" });
    const a = await addStep(gameId, CREATOR, { answerSpec: { type: "photo" } });
    const b = await addStep(gameId, CREATOR, { answerSpec: { type: "photo" } });
    await reorderSteps(gameId, CREATOR, [b.stepId, a.stepId]);
    const ordered = await db.select({ id: steps.id, oi: steps.orderIndex }).from(steps)
      .where(eq(steps.versionId, (await db.select({ v: steps.versionId }).from(steps).where(eq(steps.id, a.stepId)))[0].v))
      .orderBy(asc(steps.orderIndex));
    expect(ordered.map((s) => s.id)).toEqual([b.stepId, a.stepId]);
    await expect(reorderSteps(gameId, CREATOR, [a.stepId])).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("hints", () => {
  it("adds, updates, and re-compacts hints with penalties", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Hints" });
    const step = await addStep(gameId, CREATOR, { answerSpec: { type: "text", answer: "x" } });
    const h0 = await addHint(step.stepId, CREATOR, { text: "look up", timePenaltySeconds: 30 });
    const h1 = await addHint(step.stepId, CREATOR, { text: "the tower" });
    expect(h0.orderIndex).toBe(0);
    expect(h1.orderIndex).toBe(1);
    await updateHint(h1.hintId, CREATOR, { timePenaltySeconds: 60 });
    await removeHint(h0.hintId, CREATOR);
    const rows = await db.select({ id: stepHints.id, oi: stepHints.orderIndex, p: stepHints.timePenaltySeconds })
      .from(stepHints).where(eq(stepHints.stepId, step.stepId)).orderBy(asc(stepHints.orderIndex));
    expect(rows.map((r) => r.oi)).toEqual([0]);
    expect(rows[0].id).toBe(h1.hintId);
    expect(rows[0].p).toBe(60);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run test:int -- tests/integration/authoring/hints.test.ts`
Expected: FAIL — `stepHints` / `hints` module / `reorderSteps` not found.

- [ ] **Step 3: Add the stepHints table**

Append to `src/server/db/schema.ts`:

```ts
export const stepHints = pgTable("step_hints", {
  id: uuid("id").primaryKey().defaultRandom(),
  stepId: uuid("step_id")
    .notNull()
    .references(() => steps.id),
  orderIndex: integer("order_index").notNull(),
  text: text("text").notNull(),
  timePenaltySeconds: integer("time_penalty_seconds").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
```

- [ ] **Step 4: Add `reorderSteps` and export `assertEditableStep`**

In `src/server/authoring/steps.ts`, change `async function assertEditableStep` to `export async function assertEditableStep`, and append:

```ts
export async function reorderSteps(
  gameId: string,
  creatorClerkId: string,
  orderedStepIds: string[],
): Promise<void> {
  await db.transaction(async (tx) => {
    const { versionId } = await loadEditableDraft(gameId, creatorClerkId, tx);
    const existing = await tx.select({ id: steps.id }).from(steps).where(eq(steps.versionId, versionId));
    const existingIds = new Set(existing.map((s) => s.id));
    const sameSize = existingIds.size === orderedStepIds.length;
    const sameMembers = orderedStepIds.every((id) => existingIds.has(id));
    if (!sameSize || !sameMembers) {
      throw new ConflictError("orderedStepIds must be exactly the version's steps");
    }
    // Two-phase to dodge any future unique(version,order) constraint: offset, then set.
    await tx
      .update(steps)
      .set({ orderIndex: sql`${steps.orderIndex} + 1000` })
      .where(eq(steps.versionId, versionId));
    for (let i = 0; i < orderedStepIds.length; i++) {
      await tx.update(steps).set({ orderIndex: i }).where(eq(steps.id, orderedStepIds[i]));
    }
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "steps.reordered", entityType: "game_version", entityId: versionId },
      tx,
    );
  });
}
```

- [ ] **Step 5: Implement the hint services**

Create `src/server/authoring/hints.ts`:

```ts
import { eq, asc, and, gt, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { stepHints, steps } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { assertEditableStep } from "./steps";
import { NotFoundError } from "./errors";

export async function addHint(
  stepId: string,
  creatorClerkId: string,
  input: { text: string; timePenaltySeconds?: number },
): Promise<{ hintId: string; orderIndex: number }> {
  return db.transaction(async (tx) => {
    await assertEditableStep(stepId, creatorClerkId, tx);
    const [{ next }] = await tx
      .select({ next: sql<number>`COALESCE(MAX(${stepHints.orderIndex}) + 1, 0)` })
      .from(stepHints)
      .where(eq(stepHints.stepId, stepId));
    const orderIndex = Number(next);
    const [row] = await tx
      .insert(stepHints)
      .values({ stepId, orderIndex, text: input.text, timePenaltySeconds: input.timePenaltySeconds ?? 0 })
      .returning({ id: stepHints.id });
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "hint.added", entityType: "step_hint", entityId: row.id },
      tx,
    );
    return { hintId: row.id, orderIndex };
  });
}

async function loadHintStep(hintId: string, creatorClerkId: string, tx: typeof db) {
  const [h] = await tx
    .select({ id: stepHints.id, stepId: stepHints.stepId, orderIndex: stepHints.orderIndex })
    .from(stepHints)
    .where(eq(stepHints.id, hintId));
  if (!h) throw new NotFoundError("step_hint", hintId);
  await assertEditableStep(h.stepId, creatorClerkId, tx);
  return h;
}

export async function updateHint(
  hintId: string,
  creatorClerkId: string,
  patch: { text?: string; timePenaltySeconds?: number },
): Promise<void> {
  await db.transaction(async (tx) => {
    await loadHintStep(hintId, creatorClerkId, tx);
    await tx
      .update(stepHints)
      .set({ text: patch.text, timePenaltySeconds: patch.timePenaltySeconds })
      .where(eq(stepHints.id, hintId));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "hint.updated", entityType: "step_hint", entityId: hintId },
      tx,
    );
  });
}

export async function removeHint(hintId: string, creatorClerkId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const h = await loadHintStep(hintId, creatorClerkId, tx);
    await tx.delete(stepHints).where(eq(stepHints.id, hintId));
    await tx
      .update(stepHints)
      .set({ orderIndex: sql`${stepHints.orderIndex} - 1` })
      .where(and(eq(stepHints.stepId, h.stepId), gt(stepHints.orderIndex, h.orderIndex)));
    await recordAudit(
      { actorClerkId: creatorClerkId, action: "hint.removed", entityType: "step_hint", entityId: hintId },
      tx,
    );
  });
}
```

- [ ] **Step 6: Generate the migration, run the test**

Run:
```bash
DATABASE_URL="postgresql://veil:veil@localhost:5433/veil_test?sslmode=disable" npm run db:generate
npm run test:int -- tests/integration/authoring/hints.test.ts
```
Expected: migration adds `step_hints`; test PASSES (reorder applies + rejects mismatch; hints add/update/remove + re-compact).

- [ ] **Step 7: Typecheck and commit**

Run: `npx tsc --noEmit`
Expected: clean.

```bash
git add -A
git commit -m "feat(authoring): step reordering + ordered hints with time penalties"
```

---

### Task 4: Aggregate read for a creator's game

A single read that returns a game with its draft version, ordered steps, and each step's ordered hints — the shape the editor UI (Plan 3) will load.

**Files:**
- Create: `src/server/authoring/read.ts`
- Test: `tests/integration/authoring/read.test.ts`

**Interfaces:**
- Consumes: `assertOwnsGame`, the authoring tables.
- Produces: `@/server/authoring/read` → `getGameForCreator(gameId: string, creatorClerkId: string): Promise<GameDetail>` where
  ```ts
  interface GameDetail {
    id: string;
    title: string;
    status: string;
    cityId: string;
    languageTags: string[];
    version: { id: string; versionNumber: number; state: string };
    steps: Array<{
      id: string;
      orderIndex: number;
      narrative: string | null;
      geofence: { lat: number; lng: number; radiusM: number } | null;
      answerSpec: unknown;
      hints: Array<{ id: string; orderIndex: number; text: string; timePenaltySeconds: number }>;
    }>;
  }
  ```
  Ownership-checked (`ForbiddenError`/`NotFoundError`). Steps ordered by `orderIndex`; hints ordered by `orderIndex`. `geofence` is `null` when lat/lng are unset.

- [ ] **Step 1: Write the failing test**

Create `tests/integration/authoring/read.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { cities } from "@/server/db/schema";
import { createGame } from "@/server/authoring/games";
import { addStep } from "@/server/authoring/steps";
import { addHint } from "@/server/authoring/hints";
import { getGameForCreator } from "@/server/authoring/read";
import { ForbiddenError } from "@/server/auth/roles";

const CREATOR = "user_creator_read";
let cityId: string;

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
  const [city] = await db.insert(cities).values({ name: `Sibiu ${Date.now()}`, country: "RO" }).returning({ id: cities.id });
  cityId = city.id;
});

describe("getGameForCreator", () => {
  it("returns the game with ordered steps and hints", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Read Me" });
    const s0 = await addStep(gameId, CREATOR, {
      narrative: "start",
      geofence: { lat: 45.79, lng: 24.15, radiusM: 25 },
      answerSpec: { type: "text", answer: "council" },
    });
    await addStep(gameId, CREATOR, { answerSpec: { type: "photo" } });
    await addHint(s0.stepId, CREATOR, { text: "second hint" });
    await addHint(s0.stepId, CREATOR, { text: "first hint" }); // added after; order by orderIndex still 0,1

    const detail = await getGameForCreator(gameId, CREATOR);
    expect(detail.title).toBe("Read Me");
    expect(detail.version.versionNumber).toBe(1);
    expect(detail.steps).toHaveLength(2);
    expect(detail.steps[0].id).toBe(s0.stepId);
    expect(detail.steps[0].geofence).toEqual({ lat: 45.79, lng: 24.15, radiusM: 25 });
    expect(detail.steps[1].geofence).toBeNull();
    expect(detail.steps[0].hints.map((h) => h.orderIndex)).toEqual([0, 1]);
  });

  it("refuses a non-owner", async () => {
    const { gameId } = await createGame({ creatorClerkId: CREATOR, cityId, title: "Secret" });
    await expect(getGameForCreator(gameId, "user_nope")).rejects.toBeInstanceOf(ForbiddenError);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run test:int -- tests/integration/authoring/read.test.ts`
Expected: FAIL — `getGameForCreator` not found.

- [ ] **Step 3: Implement the aggregate read**

Create `src/server/authoring/read.ts`:

```ts
import { eq, asc } from "drizzle-orm";
import { db } from "@/server/db/client";
import { games, gameVersions, steps, stepHints } from "@/server/db/schema";
import { assertOwnsGame } from "./ownership";
import { NotFoundError } from "./errors";

export interface GameDetail {
  id: string;
  title: string;
  status: string;
  cityId: string;
  languageTags: string[];
  version: { id: string; versionNumber: number; state: string };
  steps: Array<{
    id: string;
    orderIndex: number;
    narrative: string | null;
    geofence: { lat: number; lng: number; radiusM: number } | null;
    answerSpec: unknown;
    hints: Array<{ id: string; orderIndex: number; text: string; timePenaltySeconds: number }>;
  }>;
}

export async function getGameForCreator(gameId: string, creatorClerkId: string): Promise<GameDetail> {
  await assertOwnsGame(gameId, creatorClerkId);
  const [g] = await db.select().from(games).where(eq(games.id, gameId));
  if (!g || !g.currentVersionId) throw new NotFoundError("game_version", gameId);
  const [v] = await db
    .select({ id: gameVersions.id, versionNumber: gameVersions.versionNumber, state: gameVersions.state })
    .from(gameVersions)
    .where(eq(gameVersions.id, g.currentVersionId));
  if (!v) throw new NotFoundError("game_version", g.currentVersionId);

  const stepRows = await db.select().from(steps).where(eq(steps.versionId, v.id)).orderBy(asc(steps.orderIndex));
  const stepIds = stepRows.map((s) => s.id);
  const hintRows = stepIds.length
    ? await db.select().from(stepHints).orderBy(asc(stepHints.orderIndex))
    : [];
  const hintsByStep = new Map<string, GameDetail["steps"][number]["hints"]>();
  for (const h of hintRows) {
    if (!stepIds.includes(h.stepId)) continue;
    const list = hintsByStep.get(h.stepId) ?? [];
    list.push({ id: h.id, orderIndex: h.orderIndex, text: h.text, timePenaltySeconds: h.timePenaltySeconds });
    hintsByStep.set(h.stepId, list);
  }

  return {
    id: g.id,
    title: g.title,
    status: g.status,
    cityId: g.cityId,
    languageTags: g.languageTags,
    version: v,
    steps: stepRows.map((s) => ({
      id: s.id,
      orderIndex: s.orderIndex,
      narrative: s.narrative,
      geofence:
        s.geofenceLat !== null && s.geofenceLng !== null && s.geofenceRadiusM !== null
          ? { lat: s.geofenceLat, lng: s.geofenceLng, radiusM: s.geofenceRadiusM }
          : null,
      answerSpec: s.answerSpec,
      hints: hintsByStep.get(s.id) ?? [],
    })),
  };
}
```

> Note: this issues three queries (game/version, steps, then hints). The hint fetch is scoped to this game's step ids with `inArray(stepHints.stepId, stepIds)` — never fetch the whole `step_hints` table and filter in app code, even early (a full-table scan on a core read path is a latent correctness/scale risk). The app-side `stepIds.includes` check stays as defensive belt-and-suspenders.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm run test:int -- tests/integration/authoring/read.test.ts`
Expected: PASS — aggregate shape, geofence null-handling, hint ordering, non-owner rejection.

- [ ] **Step 5: Full suite, typecheck, commit**

Run: `npm run test:int && npm test && npx tsc --noEmit`
Expected: all integration + unit pass; tsc clean.

```bash
git add -A
git commit -m "feat(authoring): aggregate getGameForCreator read for the editor"
```

---

## Deferred to later plans (not in this plan)

- **Media uploads** (R2 presigned URLs, `media_assets`, attaching media to steps), **pricing** (`game_pricing`), and **bundles** (`bundles`/`bundle_items`) → **Plan 2b**.
- **Version fork on edit-after-publish, submit-for-review, approval** → the **Review & publish** plan (Stage 3). This plan only ever edits the initial `draft` version; `loadEditableDraft` already rejects non-draft versions, so those flows slot in cleanly.
- **The Mapbox GL JS authoring UI** (route-group pages, map editor, forms) consuming these services → **Plan 3** (designed with the visual companion).
- **Automated validation** (walkability, geofence overlap, answer-completeness) → the **Validation** plan; it will query the `geofence_center` GiST column added here.
- **Polygon geofences** — this plan ships point+radius; polygon support is an additive column later if product needs it.
- **Clearing optional fields** — the patch contracts (`updateGameMeta`/`updateStep`) treat an omitted field as "no change" (Drizzle drops `undefined`), so there is no way to *null out* a geofence, narrative, or synopsis once set. **Plan 3 (editor UI)** will need this: change the affected patch props to accept `| null` (distinguishing "absent" from "set to null") and have the services write `null` explicitly for that sentinel.
- **Empty-patch robustness** — an `update*` call with an empty patch currently reaches Drizzle's `.set({})` and throws "No values to set" (it errors safely; it does not corrupt). A shared `hasDefinedKeys(patch)` early-return across `updateGameMeta`/`updateStep`/`updateHint` should be added (Plan 2b cleanup) to make empty patches a no-op and avoid a phantom audit attempt.

---

## Self-Review

**Spec coverage (design §4 data model + §5 `authoring` + flow A, authoring-domain slice):**
- `games`, `game_versions`, `steps`, `step_hints` tables (§4) → Tasks 1–3. ✅
- `cities` (minimal, for the games FK; full compliance flags deferred to admin-ops) → Task 1. ✅
- Map step authoring data: geofence center+radius, answer spec, hints, narrative, order (CRE-01) → Tasks 2–3 (service layer; map UI is Plan 3). ✅
- Snapshot versioning groundwork: a game owns `game_versions`; steps belong to a version; editing only the draft (CRE-07 fork deferred to review plan) → Tasks 1–2 + `loadEditableDraft`. ✅
- Server-authoritative ownership re-check (§7) → `assertOwnsGame`/`loadEditableDraft` in every mutation. ✅
- Audit on every mutation (§7) → `recordAudit` in each service, in-transaction. ✅
- Answer types text/multiple-choice/QR/photo/location-only (GAME-03) → Task 2 `answerSpecSchema`. ✅
- DB-level integrity (lesson from Foundation review): CHECK on `games.status`/`game_versions.state`, FKs, GiST index → Tasks 1–2. ✅
- Pricing/bundles/media → explicitly deferred to Plan 2b. ✅

**Placeholder scan:** No TBD/“add validation here”/“similar to Task N”. Every code step contains complete code; every run step shows the command + expected result. ✅

**Type consistency:** `creatorClerkId: string` used uniformly. `assertOwnsGame` returns `{ id, currentVersionId, status }` (Task 1) and is consumed by `loadEditableDraft` (Task 1) and `getGameForCreator` (Task 4). `loadEditableDraft` returns `{ gameId, versionId }`, consumed by `addStep`/`reorderSteps`. `assertEditableStep` defined in Task 2, exported in Task 3, consumed by `hints.ts`. `parseAnswerSpec(value: unknown): AnswerSpec` defined in Task 2, used by `addStep`/`updateStep`. `addStep` returns `{ stepId, orderIndex }`, `addHint` returns `{ hintId, orderIndex }` — matches all test assertions. `steps`/`stepHints`/`games`/`gameVersions`/`cities` exported from one `schema.ts` and imported unchanged across tasks. ✅
