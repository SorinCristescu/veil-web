# Veil Studio+Admin — Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the Next.js app shell with Clerk auth + role gating, a Neon/PostGIS database via Drizzle, and an append-only audit-log primitive — the foundation every later stage builds on.

**Architecture:** A single Next.js (App Router) modular monolith. Database access goes through a shared `src/server/db` layer (Drizzle + raw PostGIS SQL). Auth is Clerk; roles (`player|creator|admin|merchant`) live in Clerk `publicMetadata` and are mirrored into a `users` table. Authorization is enforced in the service layer — every Server Action re-checks role + ownership. Route groups `(studio)`, `(admin)`, `(account)` separate creator/admin/shared surfaces.

**Tech Stack:** Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS · shadcn/ui · Clerk (`@clerk/nextjs` v6) · Neon Postgres + PostGIS · Drizzle ORM (`@neondatabase/serverless`) · Vitest (unit/integration) · Playwright (E2E) · `next-intl` (i18n).

## Global Constraints

These apply to **every task** in this and all later plans:

- **Runtime:** Node.js ≥ 20. Next.js 15, React 19.
- **Language:** TypeScript, `strict: true`. No `any` in committed code.
- **Auth:** Clerk is the identity source. Roles are `player | creator | admin | merchant`. Every Server Action and Route Handler re-checks role + ownership server-side; the client is never trusted for authz.
- **Database:** Neon Postgres with the **PostGIS** extension. All DB access via the shared `src/server/db` Drizzle layer. Geometry uses `geography(...,4326)` (introduced in later plans).
- **Trust boundary:** Creator/AI/POI content is **data, never commands**. It may only populate editable fields; it must never trigger publish, money movement, permission changes, or external sends.
- **Audit:** `audit_log` is append-only. Every state-changing admin/creator action records an audit entry.
- **i18n:** Romanian + English supported from the start (`next-intl`). Default locale `en`.
- **Money:** This app never initiates transfers from content. (No money code in this plan; constraint stated for continuity.)

---

## File Structure

```
veil-web/
├─ package.json                      # scripts + deps
├─ tsconfig.json                     # strict TS, path alias @/*
├─ next.config.ts
├─ tailwind.config.ts
├─ postcss.config.mjs
├─ vitest.config.ts                  # unit + integration test runner
├─ vitest.setup.ts                   # loads test env
├─ playwright.config.ts              # E2E runner
├─ docker-compose.test.yml           # postgis container for integration tests
├─ drizzle.config.ts                 # drizzle-kit migration config
├─ .env.example                      # documents required env vars
├─ middleware.ts                     # Clerk middleware + route-group gating
├─ src/
│  ├─ env.ts                         # validated env access (zod)
│  ├─ i18n/
│  │  ├─ config.ts                   # locales = ['en','ro']
│  │  └─ request.ts                  # next-intl request config
│  ├─ server/
│  │  ├─ db/
│  │  │  ├─ client.ts                # drizzle client (Neon pool)
│  │  │  ├─ schema.ts                # users, audit_log tables
│  │  │  └─ migrations/              # generated SQL migrations
│  │  ├─ auth/
│  │  │  ├─ roles.ts                 # Role type, requireRole(), getCurrentUser()
│  │  │  └─ sync.ts                  # upsertUserFromClerk()
│  │  └─ audit/
│  │     └─ audit.ts                 # recordAudit()
│  └─ app/
│     ├─ layout.tsx                  # root layout + ClerkProvider + NextIntl
│     ├─ page.tsx                    # public landing (redirects to role home)
│     ├─ (studio)/
│     │  └─ studio/layout.tsx        # requireRole('creator')
│     │  └─ studio/page.tsx          # placeholder creator dashboard
│     ├─ (admin)/
│     │  └─ admin/layout.tsx         # requireRole('admin')
│     │  └─ admin/page.tsx           # placeholder admin dashboard
│     └─ (account)/
│        └─ account/page.tsx         # shared account page (any signed-in user)
└─ tests/
   ├─ unit/                          # pure-function tests
   ├─ integration/                   # db + service tests (need postgis)
   └─ e2e/                           # playwright specs
```

Responsibilities are split so each file has one job: `db/client.ts` owns the connection, `db/schema.ts` owns table definitions, `auth/roles.ts` owns authz checks, `audit/audit.ts` owns audit writes. Later plans add modules (`authoring`, `review`, …) alongside these without touching them.

---

### Task 1: Project scaffold & test harness

Stand up the Next.js project, Tailwind/shadcn, strict TS, and the Vitest + Playwright runners, ending with a passing sanity test.

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `tailwind.config.ts`, `postcss.config.mjs`, `vitest.config.ts`, `vitest.setup.ts`, `playwright.config.ts`, `src/env.ts`, `.env.example`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`
- Test: `tests/unit/sanity.test.ts`

**Interfaces:**
- Consumes: nothing (first task).
- Produces: `@/*` path alias resolving to `src/*`; npm scripts `dev`, `build`, `test`, `test:int`, `test:e2e`; `env` object from `src/env.ts` exposing `env.DATABASE_URL`, `env.CLERK_SECRET_KEY`, etc.

- [ ] **Step 1: Scaffold the Next.js app**

Run (in `veil-web/`, alongside the existing `prd.md`):

```bash
npx create-next-app@latest . --typescript --tailwind --app --src-dir --import-alias "@/*" --no-eslint --use-npm --yes
```

Expected: project files created under `veil-web/` and `src/`. If prompted to proceed in a non-empty directory, accept.

- [ ] **Step 2: Add dependencies**

Run:

```bash
npm install @clerk/nextjs@^6 drizzle-orm @neondatabase/serverless next-intl zod
npm install -D drizzle-kit vitest @vitejs/plugin-react vite-tsconfig-paths @playwright/test dotenv tsx
npx playwright install chromium
```

Expected: dependencies added to `package.json`, no install errors.

- [ ] **Step 3: Set strict TS and path alias**

Replace `tsconfig.json` with:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["dom", "dom.iterable", "ES2022"],
    "allowJs": false,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 4: Add validated env access**

Create `src/env.ts`:

```ts
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: z.string().min(1),
  CLERK_SECRET_KEY: z.string().min(1),
  CLERK_WEBHOOK_SECRET: z.string().min(1).optional(),
});

// Partial validation: tests and build may not have every var. Parse lazily.
export const env = schema.partial().parse({
  DATABASE_URL: process.env.DATABASE_URL,
  NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY,
  CLERK_SECRET_KEY: process.env.CLERK_SECRET_KEY,
  CLERK_WEBHOOK_SECRET: process.env.CLERK_WEBHOOK_SECRET,
});

export function requireEnv<K extends keyof typeof env>(key: K): NonNullable<(typeof env)[K]> {
  const value = env[key];
  if (value === undefined) throw new Error(`Missing required env var: ${key}`);
  return value as NonNullable<(typeof env)[K]>;
}
```

Create `.env.example`:

```bash
DATABASE_URL="postgresql://user:pass@host/db?sslmode=require"
TEST_DATABASE_URL="postgresql://veil:veil@localhost:5433/veil_test"
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY="pk_test_..."
CLERK_SECRET_KEY="sk_test_..."
CLERK_WEBHOOK_SECRET="whsec_..."
```

- [ ] **Step 5: Configure Vitest**

Create `vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    environment: "node",
    setupFiles: ["./vitest.setup.ts"],
    include: ["tests/unit/**/*.test.ts", "tests/integration/**/*.test.ts"],
  },
});
```

Create `vitest.setup.ts`:

```ts
import { config } from "dotenv";
config({ path: ".env.test", override: false });
config({ path: ".env", override: false });
```

- [ ] **Step 6: Configure Playwright**

Create `playwright.config.ts`:

```ts
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  use: { baseURL: "http://localhost:3000" },
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
```

- [ ] **Step 7: Add npm scripts**

In `package.json`, set the `scripts` block to:

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "test": "vitest run tests/unit",
    "test:int": "vitest run tests/integration",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "tsx src/server/db/migrate.ts"
  }
}
```

- [ ] **Step 8: Write the failing sanity test**

Create `tests/unit/sanity.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { requireEnv } from "@/env";

describe("test harness", () => {
  it("runs and resolves the @/* alias", () => {
    expect(typeof requireEnv).toBe("function");
  });
});
```

- [ ] **Step 9: Run it to verify it passes**

Run: `npm test`
Expected: PASS — 1 passed. (Confirms Vitest + tsconfig path alias + env module all load.)

- [ ] **Step 10: Verify the app builds**

Run: `npm run build`
Expected: build completes with no type errors.

- [ ] **Step 11: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js app with Vitest + Playwright harness"
```

---

### Task 2: Database client & PostGIS smoke test

Wire Drizzle to Postgres, enable PostGIS, and prove geospatial SQL runs — against a Dockerized `postgis/postgis` container for tests.

**Files:**
- Create: `docker-compose.test.yml`, `src/server/db/client.ts`, `drizzle.config.ts`, `.env.test`
- Test: `tests/integration/db.test.ts`

**Interfaces:**
- Consumes: `env.DATABASE_URL` from Task 1.
- Produces: `db` (Drizzle client) and `pool` (`Pool`) exported from `@/server/db/client`; a Dockerized test DB on `localhost:5433` with PostGIS enabled.

- [ ] **Step 1: Define the test database container**

Create `docker-compose.test.yml`:

```yaml
services:
  postgis:
    image: postgis/postgis:16-3.4
    environment:
      POSTGRES_USER: veil
      POSTGRES_PASSWORD: veil
      POSTGRES_DB: veil_test
    ports:
      - "5433:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U veil -d veil_test"]
      interval: 2s
      timeout: 5s
      retries: 15
```

Create `.env.test`:

```bash
DATABASE_URL="postgresql://veil:veil@localhost:5433/veil_test?sslmode=disable"
```

- [ ] **Step 2: Create the Drizzle client**

Create `src/server/db/client.ts`:

```ts
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import { neonConfig } from "@neondatabase/serverless";
import * as schema from "./schema";
import { requireEnv } from "@/env";

// Neon's serverless driver needs a WebSocket impl in Node.
neonConfig.webSocketConstructor = ws;
// Allow plain Postgres (Docker) in tests where there's no Neon proxy.
if (process.env.NODE_ENV !== "production") {
  neonConfig.poolQueryViaFetch = false;
}

export const pool = new Pool({ connectionString: requireEnv("DATABASE_URL") });
export const db = drizzle(pool, { schema });
```

> Note: `./schema` is created in Task 3. For this task, create a temporary empty `src/server/db/schema.ts` containing `export {};` so the import resolves; Task 3 fills it in.

Create `src/server/db/schema.ts`:

```ts
export {};
```

- [ ] **Step 3: Configure drizzle-kit**

Create `drizzle.config.ts`:

```ts
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/server/db/schema.ts",
  out: "./src/server/db/migrations",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL! },
});
```

- [ ] **Step 4: Write the failing PostGIS smoke test**

Create `tests/integration/db.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { pool } from "@/server/db/client";

describe("database", () => {
  beforeAll(async () => {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  });

  it("connects and runs a PostGIS function", async () => {
    const result = await pool.query<{ d: number }>(
      "SELECT ST_Distance(ST_MakePoint(0,0)::geography, ST_MakePoint(0,1)::geography) AS d;"
    );
    // ~111 km between 0,0 and 0,1 degrees of latitude.
    expect(Number(result.rows[0].d)).toBeGreaterThan(110_000);
  });
});
```

- [ ] **Step 5: Start the test DB and run the test (expect it to pass once DB is up)**

Run:

```bash
docker compose -f docker-compose.test.yml up -d
npm run test:int
```

Expected: PASS — the query returns a distance > 110 000 m, proving Drizzle's pool connects and PostGIS is enabled.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat(db): add Drizzle/Neon client and PostGIS smoke test"
```

---

### Task 3: Schema & migration — `users` and `audit_log`

Define the two foundational tables and a migration runner.

**Files:**
- Modify: `src/server/db/schema.ts` (replace the placeholder)
- Create: `src/server/db/migrate.ts`, generated migration under `src/server/db/migrations/`
- Test: `tests/integration/schema.test.ts`

**Interfaces:**
- Consumes: `db`, `pool` from Task 2.
- Produces: Drizzle tables `users` and `auditLog` exported from `@/server/db/schema` with these columns:
  - `users`: `id` (uuid pk), `clerkId` (text, unique, not null), `displayName` (text), `locale` (text, default `'en'`), `role` (text, not null, default `'player'`), `createdAt`, `updatedAt`.
  - `auditLog`: `id` (uuid pk), `actorClerkId` (text, not null), `action` (text, not null), `entityType` (text, not null), `entityId` (text), `metadata` (jsonb), `createdAt`. Append-only (no update/delete in app code).
  - A `runMigrations()` function in `@/server/db/migrate`.

- [ ] **Step 1: Write the failing schema test**

Create `tests/integration/schema.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { eq } from "drizzle-orm";

describe("schema", () => {
  beforeAll(async () => {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
    await runMigrations();
  });

  it("inserts and reads a user with default role 'player'", async () => {
    await db.insert(users).values({ clerkId: "user_test_1", displayName: "Ana" });
    const [row] = await db.select().from(users).where(eq(users.clerkId, "user_test_1"));
    expect(row.role).toBe("player");
    expect(row.locale).toBe("en");
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run test:int -- tests/integration/schema.test.ts`
Expected: FAIL — `users` not exported / `runMigrations` not found.

- [ ] **Step 3: Define the schema**

Replace `src/server/db/schema.ts` with:

```ts
import { pgTable, uuid, text, jsonb, timestamp } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  clerkId: text("clerk_id").notNull().unique(),
  displayName: text("display_name"),
  locale: text("locale").notNull().default("en"),
  role: text("role").notNull().default("player"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorClerkId: text("actor_clerk_id").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
```

- [ ] **Step 4: Create the migration runner**

Create `src/server/db/migrate.ts`:

```ts
import { migrate } from "drizzle-orm/neon-serverless/migrator";
import { db, pool } from "./client";

export async function runMigrations(): Promise<void> {
  await migrate(db, { migrationsFolder: "./src/server/db/migrations" });
}

// Allow `tsx src/server/db/migrate.ts` to run migrations directly.
if (process.argv[1] && process.argv[1].endsWith("migrate.ts")) {
  runMigrations()
    .then(() => pool.end())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
```

- [ ] **Step 5: Generate the migration SQL**

Run:

```bash
DATABASE_URL="postgresql://veil:veil@localhost:5433/veil_test?sslmode=disable" npm run db:generate
```

Expected: a `*.sql` file appears in `src/server/db/migrations/` creating `users` and `audit_log`.

- [ ] **Step 6: Run the test to verify it passes**

Run: `npm run test:int -- tests/integration/schema.test.ts`
Expected: PASS — user inserted, default role is `player`.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat(db): add users and audit_log schema + migration runner"
```

---

### Task 4: Audit-log primitive

A single service function every later module uses to record append-only audit entries.

**Files:**
- Create: `src/server/audit/audit.ts`
- Test: `tests/integration/audit.test.ts`

**Interfaces:**
- Consumes: `db` from Task 2; `auditLog` from Task 3.
- Produces: `recordAudit(entry)` where
  `entry: { actorClerkId: string; action: string; entityType: string; entityId?: string; metadata?: Record<string, unknown> }`,
  returning `Promise<void>`. Accepts an optional Drizzle transaction handle as a second arg so callers can record audit atomically with their write.

- [ ] **Step 1: Write the failing test**

Create `tests/integration/audit.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { auditLog } from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { recordAudit } from "@/server/audit/audit";
import { eq } from "drizzle-orm";

describe("recordAudit", () => {
  beforeAll(async () => {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
    await runMigrations();
  });

  it("writes an append-only audit entry", async () => {
    await recordAudit({
      actorClerkId: "user_admin_1",
      action: "game.approved",
      entityType: "game_version",
      entityId: "ver_123",
      metadata: { note: "looks good" },
    });
    const rows = await db
      .select()
      .from(auditLog)
      .where(eq(auditLog.entityId, "ver_123"));
    expect(rows).toHaveLength(1);
    expect(rows[0].action).toBe("game.approved");
    expect(rows[0].metadata).toEqual({ note: "looks good" });
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm run test:int -- tests/integration/audit.test.ts`
Expected: FAIL — `recordAudit` not found.

- [ ] **Step 3: Implement `recordAudit`**

Create `src/server/audit/audit.ts`:

```ts
import { db } from "@/server/db/client";
import { auditLog } from "@/server/db/schema";

type DbLike = Pick<typeof db, "insert">;

export interface AuditEntry {
  actorClerkId: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Append an audit entry. Pass `tx` to record atomically inside a caller's
 * transaction. Audit rows are never updated or deleted by app code.
 */
export async function recordAudit(entry: AuditEntry, tx: DbLike = db): Promise<void> {
  await tx.insert(auditLog).values({
    actorClerkId: entry.actorClerkId,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    metadata: entry.metadata,
  });
}
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm run test:int -- tests/integration/audit.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(audit): add append-only recordAudit primitive"
```

---

### Task 5: Clerk auth integration & user sync

Wire ClerkProvider, middleware, and a function that mirrors a Clerk user into the `users` table with its role.

**Files:**
- Create: `middleware.ts`, `src/server/auth/sync.ts`
- Modify: `src/app/layout.tsx` (wrap with `ClerkProvider`)
- Test: `tests/integration/sync.test.ts`

**Interfaces:**
- Consumes: `db`, `users` from earlier tasks.
- Produces:
  - `upsertUserFromClerk(input)` where
    `input: { clerkId: string; displayName?: string | null; locale?: string | null; role?: Role }`,
    returning `Promise<{ id: string; role: Role }>`. Inserts on first sight, updates name/locale/role on repeat.
  - `middleware.ts` running `clerkMiddleware()` over all app routes.

- [ ] **Step 1: Add Clerk middleware**

Create `middleware.ts`:

```ts
import { clerkMiddleware } from "@clerk/nextjs/server";

export default clerkMiddleware();

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
```

- [ ] **Step 2: Wrap the root layout with ClerkProvider**

Replace `src/app/layout.tsx` with:

```tsx
import type { ReactNode } from "react";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <ClerkProvider>
      <html lang="en">
        <body>{children}</body>
      </html>
    </ClerkProvider>
  );
}
```

- [ ] **Step 3: Write the failing sync test**

Create `tests/integration/sync.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { runMigrations } from "@/server/db/migrate";
import { upsertUserFromClerk } from "@/server/auth/sync";
import { eq } from "drizzle-orm";

describe("upsertUserFromClerk", () => {
  beforeAll(async () => {
    await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
    await runMigrations();
  });

  it("inserts a new user then updates role on repeat", async () => {
    const first = await upsertUserFromClerk({ clerkId: "user_sync_1", displayName: "Ben" });
    expect(first.role).toBe("player");

    const second = await upsertUserFromClerk({ clerkId: "user_sync_1", role: "creator" });
    expect(second.id).toBe(first.id);
    expect(second.role).toBe("creator");

    const [row] = await db.select().from(users).where(eq(users.clerkId, "user_sync_1"));
    expect(row.role).toBe("creator");
  });
});
```

- [ ] **Step 4: Run it to verify it fails**

Run: `npm run test:int -- tests/integration/sync.test.ts`
Expected: FAIL — `upsertUserFromClerk` not found.

- [ ] **Step 5: Implement user sync**

Create `src/server/auth/sync.ts`:

```ts
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { eq } from "drizzle-orm";

export const ROLES = ["player", "creator", "admin", "merchant"] as const;
export type Role = (typeof ROLES)[number];

export interface SyncInput {
  clerkId: string;
  displayName?: string | null;
  locale?: string | null;
  role?: Role;
}

export async function upsertUserFromClerk(input: SyncInput): Promise<{ id: string; role: Role }> {
  const [existing] = await db.select().from(users).where(eq(users.clerkId, input.clerkId));

  if (!existing) {
    const [created] = await db
      .insert(users)
      .values({
        clerkId: input.clerkId,
        displayName: input.displayName ?? null,
        locale: input.locale ?? "en",
        role: input.role ?? "player",
      })
      .returning({ id: users.id, role: users.role });
    return { id: created.id, role: created.role as Role };
  }

  const [updated] = await db
    .update(users)
    .set({
      displayName: input.displayName ?? existing.displayName,
      locale: input.locale ?? existing.locale,
      role: input.role ?? (existing.role as Role),
      updatedAt: new Date(),
    })
    .where(eq(users.clerkId, input.clerkId))
    .returning({ id: users.id, role: users.role });
  return { id: updated.id, role: updated.role as Role };
}
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `npm run test:int -- tests/integration/sync.test.ts`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat(auth): add Clerk middleware, provider, and user sync"
```

---

### Task 6: Role-gating helper (`requireRole`, `getCurrentUser`)

The service-layer authz primitive every Server Action and gated layout uses.

**Files:**
- Create: `src/server/auth/roles.ts`
- Test: `tests/unit/roles.test.ts`

**Interfaces:**
- Consumes: `Role` from Task 5.
- Produces:
  - `getCurrentUser(): Promise<{ clerkId: string; role: Role } | null>` — reads the Clerk session + role from `publicMetadata`.
  - `requireRole(role: Role): Promise<{ clerkId: string; role: Role }>` — throws `UnauthorizedError` if no session, `ForbiddenError` if role mismatch (admins pass any check).
  - Exported `UnauthorizedError`, `ForbiddenError` classes.
  - Internal pure function `assertRole(user, required)` (tested directly without Clerk).

- [ ] **Step 1: Write the failing unit test for the pure check**

Create `tests/unit/roles.test.ts`:

```ts
import { describe, it, expect } from "vitest";
import { assertRole, UnauthorizedError, ForbiddenError } from "@/server/auth/roles";

describe("assertRole", () => {
  it("throws Unauthorized when there is no user", () => {
    expect(() => assertRole(null, "creator")).toThrow(UnauthorizedError);
  });

  it("throws Forbidden when the role does not match", () => {
    expect(() => assertRole({ clerkId: "u1", role: "player" }, "creator")).toThrow(ForbiddenError);
  });

  it("passes when the role matches", () => {
    expect(assertRole({ clerkId: "u1", role: "creator" }, "creator")).toEqual({
      clerkId: "u1",
      role: "creator",
    });
  });

  it("lets admins pass any role requirement", () => {
    expect(assertRole({ clerkId: "u1", role: "admin" }, "creator")).toEqual({
      clerkId: "u1",
      role: "admin",
    });
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- tests/unit/roles.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the roles helper**

Create `src/server/auth/roles.ts`:

```ts
import { auth } from "@clerk/nextjs/server";
import type { Role } from "./sync";

export class UnauthorizedError extends Error {
  constructor() {
    super("Not authenticated");
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  constructor(required: Role) {
    super(`Requires role: ${required}`);
    this.name = "ForbiddenError";
  }
}

export interface CurrentUser {
  clerkId: string;
  role: Role;
}

/** Pure authz check — unit-testable without Clerk. Admins satisfy any requirement. */
export function assertRole(user: CurrentUser | null, required: Role): CurrentUser {
  if (!user) throw new UnauthorizedError();
  if (user.role !== required && user.role !== "admin") throw new ForbiddenError(required);
  return user;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const { userId, sessionClaims } = await auth();
  if (!userId) return null;
  const role = ((sessionClaims?.metadata as { role?: Role } | undefined)?.role ?? "player") as Role;
  return { clerkId: userId, role };
}

export async function requireRole(required: Role): Promise<CurrentUser> {
  const user = await getCurrentUser();
  return assertRole(user, required);
}
```

> Note: this assumes Clerk is configured to expose `publicMetadata.role` in `sessionClaims.metadata` via a session-token customization (`{"metadata": "{{user.public_metadata}}"}`). Document this in the Clerk dashboard setup; it is not code in this repo.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npm test -- tests/unit/roles.test.ts`
Expected: PASS — all 4 cases.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat(auth): add requireRole/getCurrentUser service-layer gate"
```

---

### Task 7: App shell — role-gated route groups + E2E smoke

Create the `(studio)`, `(admin)`, `(account)` route groups with role gating and a placeholder page each, plus a Playwright smoke test that protected routes redirect when signed out.

**Files:**
- Create: `src/app/(studio)/studio/layout.tsx`, `src/app/(studio)/studio/page.tsx`, `src/app/(admin)/admin/layout.tsx`, `src/app/(admin)/admin/page.tsx`, `src/app/(account)/account/page.tsx`
- Modify: `src/app/page.tsx`, `middleware.ts` (mark studio/admin/account as protected)
- Test: `tests/e2e/auth-gating.spec.ts`

**Interfaces:**
- Consumes: `requireRole`, `getCurrentUser` from Task 6.
- Produces: routes `/studio` (creator-gated), `/admin` (admin-gated), `/account` (any signed-in user). Unauthenticated access redirects to Clerk sign-in.

- [ ] **Step 1: Protect routes in middleware**

Replace `middleware.ts` with:

```ts
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isProtected = createRouteMatcher(["/studio(.*)", "/admin(.*)", "/account(.*)"]);

export default clerkMiddleware(async (auth, req) => {
  if (isProtected(req)) await auth.protect();
});

export const config = {
  matcher: ["/((?!_next|.*\\..*).*)", "/(api|trpc)(.*)"],
};
```

- [ ] **Step 2: Create the creator (studio) group**

Create `src/app/(studio)/studio/layout.tsx`:

```tsx
import type { ReactNode } from "react";
import { requireRole } from "@/server/auth/roles";

export default async function StudioLayout({ children }: { children: ReactNode }) {
  await requireRole("creator");
  return <section data-surface="studio">{children}</section>;
}
```

Create `src/app/(studio)/studio/page.tsx`:

```tsx
export default function StudioHome() {
  return <h1>Creator Studio</h1>;
}
```

- [ ] **Step 3: Create the admin group**

Create `src/app/(admin)/admin/layout.tsx`:

```tsx
import type { ReactNode } from "react";
import { requireRole } from "@/server/auth/roles";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  await requireRole("admin");
  return <section data-surface="admin">{children}</section>;
}
```

Create `src/app/(admin)/admin/page.tsx`:

```tsx
export default function AdminHome() {
  return <h1>Admin Console</h1>;
}
```

- [ ] **Step 4: Create the shared account page and update the landing page**

Create `src/app/(account)/account/page.tsx`:

```tsx
import { getCurrentUser } from "@/server/auth/roles";

export default async function AccountPage() {
  const user = await getCurrentUser();
  return <h1>Account — role: {user?.role ?? "none"}</h1>;
}
```

Replace `src/app/page.tsx` with:

```tsx
import Link from "next/link";

export default function Landing() {
  return (
    <main>
      <h1>Veil Studio</h1>
      <nav>
        <Link href="/studio">Creator Studio</Link>
        <Link href="/admin">Admin Console</Link>
        <Link href="/account">Account</Link>
      </nav>
    </main>
  );
}
```

- [ ] **Step 5: Write the failing E2E smoke test**

Create `tests/e2e/auth-gating.spec.ts`:

```ts
import { test, expect } from "@playwright/test";

test("public landing renders", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Veil Studio" })).toBeVisible();
});

test("protected studio route redirects to sign-in when signed out", async ({ page }) => {
  await page.goto("/studio");
  // Clerk redirects unauthenticated users to its sign-in flow.
  await expect(page).not.toHaveURL(/\/studio$/);
});
```

- [ ] **Step 6: Run the E2E test**

Run: `npm run test:e2e`
Expected: PASS — landing heading visible; `/studio` does not stay on `/studio` when signed out (redirected). Requires `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` + `CLERK_SECRET_KEY` in `.env` (test instance is fine).

- [ ] **Step 7: Verify full build and unit suite**

Run: `npm run build && npm test`
Expected: build succeeds; all unit tests pass.

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat(app): add role-gated studio/admin/account route groups + E2E smoke"
```

---

## Deferred to Task 8+ (later plans)

- **i18n wiring (`next-intl`)**: `src/i18n/*` config and message catalogs land with the first user-facing copy in the Authoring plan; the Global Constraint is recorded now so later tasks honor RO+EN from their first screen.
- **shadcn/ui component installs**: pulled in per-component as the Authoring plan needs them (`npx shadcn@latest add ...`), to avoid unused scaffolding now.
- **Clerk webhook → `upsertUserFromClerk`**: a `/api/webhooks/clerk` Route Handler that calls the Task 5 sync on `user.created`/`user.updated`. Added in the Authoring plan when real creator accounts first matter; `upsertUserFromClerk` is built and tested here so it's ready.

---

## Self-Review

**Spec coverage (Foundation slice of §3, §4, §5, §7):**
- Stack (Next.js/TS/Tailwind/shadcn/Clerk/Neon/PostGIS/Drizzle) → Tasks 1–2. ✅
- `users` + `audit_log` tables (§4) → Task 3. ✅
- Append-only audit primitive (§7) → Task 4. ✅
- Clerk auth + role model + user mirror (§7, ACC-01/02) → Tasks 5–6. ✅
- Service-layer authz, server-side re-check (§7) → Task 6 + gated layouts in Task 7. ✅
- Route groups `(studio)`/`(admin)`/`(account)` (§5) → Task 7. ✅
- Trust boundary / money constraints → no content-driven side effects introduced; stated as Global Constraints. ✅
- i18n RO+EN, shadcn components, Clerk webhook → explicitly deferred with rationale (not dropped). ✅

**Placeholder scan:** No "TBD"/"add error handling here"/"similar to Task N". Every code step shows complete code; every run step shows the command and expected result. ✅

**Type consistency:** `Role` defined once in `auth/sync.ts` (Task 5) and imported by `auth/roles.ts` (Task 6). `recordAudit(entry, tx?)` signature in Task 4 matches its usage description. `upsertUserFromClerk` returns `{ id, role }` in Task 5 and the test asserts exactly that. `db`/`pool` exported in Task 2 and imported unchanged in Tasks 3–5. `requireRole`/`getCurrentUser` produced in Task 6 and consumed in Task 7. ✅
