# Merchant Onboarding (no payments) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a `merchant`-role user onboard a business — identity + one-or-more map-pinned venues — submit it, and have an admin approve it so the venues go live. No payments.

**Architecture:** Two new Postgres/PostGIS tables (`merchants`, `venues`) owned by a user via `ownerClerkId` (mirrors `games.creatorClerkId`). A `src/server/merchants/` accessor module enforces the state machine and ownership. The `/merchant` page is status-gated (wizard → pending → approved). A `/admin/merchants` queue approves/rejects.

**Tech Stack:** Next.js 16 (App Router, RSC + server actions), Drizzle ORM + node-postgres, PostGIS, Clerk (roles), Mapbox via `react-map-gl` (`MapCanvas`), Vitest integration tests, Tailwind/shadcn.

## Global Constraints

- **Enums are `text` columns + `check` constraints**, not `pgEnum` (codebase convention — see `users`, `places`).
- **Ownership model:** single owner via `ownerClerkId`. No Clerk Orgs, no teams.
- **No Stripe / payouts / payout-ready** anywhere.
- **PostGIS `geom`** is `geography(Point,4326)` generated from `lng`/`lat` via `ST_SetSRID(ST_MakePoint(lng, lat),4326)::geography` (copy the `places.geom` pattern).
- **Server accessors** live in `src/server/merchants/`; **server actions** in route-local `actions.ts` returning `{ ok: true, ... } | { ok: false, error: string }`.
- **Audit:** use `recordAudit({ actorClerkId, action, entityType, entityId, metadata? }, tx?)` from `@/server/audit/audit`.
- **Errors:** reuse `NotFoundError`, `ConflictError` from `@/server/authoring/errors`; `ForbiddenError` from `@/server/auth/roles`.
- **`radiusM`** default `120`, clamped `30–500` in actions.
- Run integration tests with `npm run test:int` (needs `DATABASE_URL` to a local Postgres with PostGIS).

---

### Task 1: Data spine — `merchants` + `venues` schema + migration

**Files:**
- Modify: `src/server/db/schema.ts` (append new tables near the end, before final exports)
- Create: migration in `src/server/db/migrations/` (generated)
- Test: `tests/integration/merchants/schema.test.ts`

**Interfaces:**
- Produces: drizzle tables `merchants`, `venues` exported from `@/server/db/schema`. Columns as in spec §3. `merchants.ownerClerkId` unique. `venues.geom` generated.

- [ ] **Step 1: Write the failing test**

Create `tests/integration/merchants/schema.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { db, pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { merchants, venues } from "@/server/db/schema";
import { eq } from "drizzle-orm";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

describe("merchants/venues schema", () => {
  it("inserts a draft merchant and a venue with a generated geom", async () => {
    const owner = `user_schema_${Date.now()}`;
    const [m] = await db
      .insert(merchants)
      .values({ ownerClerkId: owner, legalName: "Cărturești", contactEmail: "a@b.ro" })
      .returning({ id: merchants.id, status: merchants.status });
    expect(m.status).toBe("draft");

    const [v] = await db
      .insert(venues)
      .values({ merchantId: m.id, name: "Carusel", lat: 44.4319, lng: 26.1015, radiusM: 120 })
      .returning({ id: venues.id, status: venues.status });
    expect(v.status).toBe("draft");

    const [row] = await db
      .select({ geom: venues.geom })
      .from(venues)
      .where(eq(venues.id, v.id));
    expect(row.geom).toBeTruthy(); // geom is generated from lng/lat
  });

  it("rejects a second merchant for the same owner (unique ownerClerkId)", async () => {
    const owner = `user_unique_${Date.now()}`;
    await db.insert(merchants).values({ ownerClerkId: owner });
    await expect(db.insert(merchants).values({ ownerClerkId: owner })).rejects.toThrow();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:int -- tests/integration/merchants/schema.test.ts`
Expected: FAIL — `merchants`/`venues` are not exported from schema.

- [ ] **Step 3: Add tables to `src/server/db/schema.ts`**

Append (after the existing tables, reusing the file's existing `geographyPoint` customType and imports — `index` and `unique` are already imported):

```ts
// ── Merchant portal ───────────────────────────────────────────────────────
export const merchants = pgTable(
  "merchants",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerClerkId: text("owner_clerk_id").notNull().unique(),
    legalName: text("legal_name"),
    vatId: text("vat_id"),
    contactEmail: text("contact_email"),
    contactPhone: text("contact_phone"),
    status: text("status").notNull().default("draft"),
    rejectionReason: text("rejection_reason"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "merchants_status_check",
      sql`${t.status} IN ('draft','pending_review','approved','rejected','suspended')`,
    ),
  ],
);

export const venues = pgTable(
  "venues",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    merchantId: uuid("merchant_id")
      .notNull()
      .references(() => merchants.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    address: text("address"),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    geom: geographyPoint("geom").generatedAlwaysAs(
      sql`ST_SetSRID(ST_MakePoint(lng, lat),4326)::geography`,
    ),
    radiusM: integer("radius_m").notNull().default(120),
    category: text("category"),
    blurb: text("blurb"),
    languages: text("languages").array().notNull().default(["ro", "en"]),
    status: text("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("venues_merchant_idx").on(t.merchantId),
    index("venues_geom_gix").using("gist", t.geom),
    check("venues_status_check", sql`${t.status} IN ('draft','live','hidden')`),
  ],
);
```

- [ ] **Step 4: Generate and apply the migration**

Run: `npm run db:generate`
Expected: a new SQL file appears under `src/server/db/migrations/` creating both tables.
Run: `npm run db:migrate`
Expected: migration applies cleanly to the local DB.

- [ ] **Step 5: Run test to verify it passes**

Run: `npm run test:int -- tests/integration/merchants/schema.test.ts`
Expected: PASS (both tests).

- [ ] **Step 6: Commit**

```bash
git add src/server/db/schema.ts src/server/db/migrations tests/integration/merchants/schema.test.ts
git commit -m "feat(db): merchants + venues tables (merchant onboarding spine)"
```

---

### Task 2: Merchant accessors + ownership + submit gate

**Files:**
- Create: `src/server/merchants/ownership.ts`
- Create: `src/server/merchants/merchant.ts`
- Test: `tests/integration/merchants/merchant.test.ts`

**Interfaces:**
- Consumes: `merchants`, `venues` tables; `recordAudit`; `NotFoundError`, `ConflictError`, `ForbiddenError`.
- Produces:
  - `getOwnedMerchant(merchantId: string, clerkId: string): Promise<Merchant>` (throws `NotFoundError`/`ForbiddenError`)
  - `getMerchantForOwner(clerkId: string): Promise<Merchant | null>`
  - `createDraftMerchant(clerkId: string): Promise<Merchant>` (idempotent)
  - `updateMerchantIdentity(clerkId, { legalName?, vatId?, contactEmail?, contactPhone? }): Promise<Merchant>`
  - `submitMerchant(clerkId: string): Promise<Merchant>` (gate → `pending_review`)
  - type `Merchant = typeof merchants.$inferSelect`

- [ ] **Step 1: Write the failing test**

Create `tests/integration/merchants/merchant.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { pool, db } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { venues } from "@/server/db/schema";
import {
  createDraftMerchant, getMerchantForOwner, updateMerchantIdentity, submitMerchant,
} from "@/server/merchants/merchant";
import { ConflictError } from "@/server/authoring/errors";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

const owner = () => `user_m_${Math.random().toString(36).slice(2)}`;

describe("merchant accessors", () => {
  it("createDraftMerchant is idempotent and getMerchantForOwner reads it back", async () => {
    const o = owner();
    const a = await createDraftMerchant(o);
    const b = await createDraftMerchant(o);
    expect(a.id).toBe(b.id);
    expect((await getMerchantForOwner(o))?.id).toBe(a.id);
  });

  it("submit fails without identity and without a venue, succeeds once both exist", async () => {
    const o = owner();
    const m = await createDraftMerchant(o);
    await expect(submitMerchant(o)).rejects.toBeInstanceOf(ConflictError);

    await updateMerchantIdentity(o, { legalName: "Caffe", contactEmail: "x@y.ro" });
    await expect(submitMerchant(o)).rejects.toBeInstanceOf(ConflictError); // still no venue

    await db.insert(venues).values({ merchantId: m.id, name: "V1", lat: 44.43, lng: 26.1 });
    const submitted = await submitMerchant(o);
    expect(submitted.status).toBe("pending_review");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:int -- tests/integration/merchants/merchant.test.ts`
Expected: FAIL — `@/server/merchants/merchant` does not exist.

- [ ] **Step 3: Implement `ownership.ts`**

Create `src/server/merchants/ownership.ts`:

```ts
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { merchants } from "@/server/db/schema";
import { ForbiddenError } from "@/server/auth/roles";
import { NotFoundError } from "@/server/authoring/errors";

export type Merchant = typeof merchants.$inferSelect;

/** Load a merchant and assert the caller owns it. */
export async function getOwnedMerchant(merchantId: string, clerkId: string): Promise<Merchant> {
  const [m] = await db.select().from(merchants).where(eq(merchants.id, merchantId));
  if (!m) throw new NotFoundError("merchant", merchantId);
  if (m.ownerClerkId !== clerkId) throw new ForbiddenError("merchant");
  return m;
}
```

- [ ] **Step 4: Implement `merchant.ts`**

Create `src/server/merchants/merchant.ts`:

```ts
import { and, eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { merchants, venues } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { ConflictError, NotFoundError } from "@/server/authoring/errors";
import type { Merchant } from "./ownership";

export type { Merchant };

export async function getMerchantForOwner(clerkId: string): Promise<Merchant | null> {
  const [m] = await db.select().from(merchants).where(eq(merchants.ownerClerkId, clerkId));
  return m ?? null;
}

/** Create the draft merchant for this owner, or return the existing one. */
export async function createDraftMerchant(clerkId: string): Promise<Merchant> {
  const existing = await getMerchantForOwner(clerkId);
  if (existing) return existing;
  const [m] = await db.insert(merchants).values({ ownerClerkId: clerkId }).returning();
  await recordAudit({ actorClerkId: clerkId, action: "merchant.created", entityType: "merchant", entityId: m.id });
  return m;
}

export interface IdentityPatch {
  legalName?: string;
  vatId?: string;
  contactEmail?: string;
  contactPhone?: string;
}

export async function updateMerchantIdentity(clerkId: string, patch: IdentityPatch): Promise<Merchant> {
  const m = await createDraftMerchant(clerkId);
  const [updated] = await db
    .update(merchants)
    .set({
      legalName: patch.legalName?.trim() ?? m.legalName,
      vatId: patch.vatId?.trim() ?? m.vatId,
      contactEmail: patch.contactEmail?.trim() ?? m.contactEmail,
      contactPhone: patch.contactPhone?.trim() ?? m.contactPhone,
      updatedAt: new Date(),
    })
    .where(eq(merchants.id, m.id))
    .returning();
  return updated;
}

/** Gate: identity (legalName + contactEmail) complete AND ≥1 venue → pending_review. */
export async function submitMerchant(clerkId: string): Promise<Merchant> {
  const m = await getMerchantForOwner(clerkId);
  if (!m) throw new NotFoundError("merchant", clerkId);
  if (!m.legalName?.trim() || !m.contactEmail?.trim()) {
    throw new ConflictError("Add your business name and a contact email before submitting.");
  }
  const venueRows = await db.select({ id: venues.id }).from(venues).where(eq(venues.merchantId, m.id));
  if (venueRows.length === 0) throw new ConflictError("Add at least one venue before submitting.");

  const [updated] = await db
    .update(merchants)
    .set({ status: "pending_review", rejectionReason: null, updatedAt: new Date() })
    .where(and(eq(merchants.id, m.id), eq(merchants.ownerClerkId, clerkId)))
    .returning();
  await recordAudit({ actorClerkId: clerkId, action: "merchant.submitted", entityType: "merchant", entityId: m.id });
  return updated;
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `npm run test:int -- tests/integration/merchants/merchant.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/server/merchants/ownership.ts src/server/merchants/merchant.ts tests/integration/merchants/merchant.test.ts
git commit -m "feat(merchants): merchant accessors + submit gate"
```

---

### Task 3: Venue accessors (ownership-guarded, radius-clamped)

**Files:**
- Create: `src/server/merchants/venues.ts`
- Test: `tests/integration/merchants/venues.test.ts`

**Interfaces:**
- Consumes: `venues` table; `getOwnedMerchant`; `recordAudit`.
- Produces:
  - `listVenues(merchantId: string): Promise<Venue[]>`
  - `addVenue(clerkId, merchantId, input: VenueInput): Promise<Venue>`
  - `updateVenue(clerkId, venueId, patch: Partial<VenueInput>): Promise<Venue>`
  - `removeVenue(clerkId, venueId): Promise<void>`
  - types `Venue = typeof venues.$inferSelect`, `VenueInput = { name; address?; lat; lng; radiusM?; category?; blurb?; languages? }`

- [ ] **Step 1: Write the failing test**

Create `tests/integration/merchants/venues.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { pool } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { createDraftMerchant } from "@/server/merchants/merchant";
import { addVenue, listVenues, updateVenue, removeVenue } from "@/server/merchants/venues";
import { ForbiddenError } from "@/server/auth/roles";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

const owner = () => `user_v_${Math.random().toString(36).slice(2)}`;

describe("venue accessors", () => {
  it("adds, clamps radius, lists, updates, and removes a venue", async () => {
    const o = owner();
    const m = await createDraftMerchant(o);
    const v = await addVenue(o, m.id, { name: "V", lat: 44.43, lng: 26.1, radiusM: 5000 });
    expect(v.radiusM).toBe(500); // clamped to max
    expect((await listVenues(m.id)).length).toBe(1);

    const u = await updateVenue(o, v.id, { name: "V2", radiusM: 10 });
    expect(u.name).toBe("V2");
    expect(u.radiusM).toBe(30); // clamped to min

    await removeVenue(o, v.id);
    expect((await listVenues(m.id)).length).toBe(0);
  });

  it("rejects a non-owner", async () => {
    const m = await createDraftMerchant(owner());
    await expect(addVenue("intruder", m.id, { name: "X", lat: 1, lng: 1 })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:int -- tests/integration/merchants/venues.test.ts`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement `venues.ts`**

Create `src/server/merchants/venues.ts`:

```ts
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { venues } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { NotFoundError } from "@/server/authoring/errors";
import { getOwnedMerchant } from "./ownership";

export type Venue = typeof venues.$inferSelect;
export interface VenueInput {
  name: string;
  address?: string;
  lat: number;
  lng: number;
  radiusM?: number;
  category?: string;
  blurb?: string;
  languages?: string[];
}

const clampRadius = (r?: number) => Math.min(500, Math.max(30, Math.round(r ?? 120)));

export async function listVenues(merchantId: string): Promise<Venue[]> {
  return db.select().from(venues).where(eq(venues.merchantId, merchantId));
}

export async function addVenue(clerkId: string, merchantId: string, input: VenueInput): Promise<Venue> {
  await getOwnedMerchant(merchantId, clerkId);
  const [v] = await db
    .insert(venues)
    .values({
      merchantId,
      name: input.name.trim() || "Untitled venue",
      address: input.address?.trim(),
      lat: input.lat,
      lng: input.lng,
      radiusM: clampRadius(input.radiusM),
      category: input.category?.trim(),
      blurb: input.blurb?.trim(),
      languages: input.languages?.length ? input.languages : ["ro", "en"],
    })
    .returning();
  await recordAudit({ actorClerkId: clerkId, action: "venue.created", entityType: "venue", entityId: v.id });
  return v;
}

/** Load a venue and assert the caller owns its merchant. */
async function ownedVenue(clerkId: string, venueId: string): Promise<Venue> {
  const [v] = await db.select().from(venues).where(eq(venues.id, venueId));
  if (!v) throw new NotFoundError("venue", venueId);
  await getOwnedMerchant(v.merchantId, clerkId);
  return v;
}

export async function updateVenue(clerkId: string, venueId: string, patch: Partial<VenueInput>): Promise<Venue> {
  const v = await ownedVenue(clerkId, venueId);
  const [updated] = await db
    .update(venues)
    .set({
      name: patch.name?.trim() ?? v.name,
      address: patch.address?.trim() ?? v.address,
      lat: patch.lat ?? v.lat,
      lng: patch.lng ?? v.lng,
      radiusM: patch.radiusM != null ? clampRadius(patch.radiusM) : v.radiusM,
      category: patch.category?.trim() ?? v.category,
      blurb: patch.blurb?.trim() ?? v.blurb,
      languages: patch.languages?.length ? patch.languages : v.languages,
    })
    .where(eq(venues.id, venueId))
    .returning();
  return updated;
}

export async function removeVenue(clerkId: string, venueId: string): Promise<void> {
  await ownedVenue(clerkId, venueId);
  await db.delete(venues).where(eq(venues.id, venueId));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:int -- tests/integration/merchants/venues.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/merchants/venues.ts tests/integration/merchants/venues.test.ts
git commit -m "feat(merchants): venue accessors with ownership + radius clamp"
```

---

### Task 4: Admin review accessors (approve / reject)

**Files:**
- Create: `src/server/merchants/admin.ts`
- Test: `tests/integration/merchants/admin.test.ts`

**Interfaces:**
- Consumes: `merchants`, `venues`; `recordAudit`; `submitMerchant` (test setup).
- Produces:
  - `listPendingMerchants(): Promise<Array<{ id; legalName; contactEmail; venueCount: number; submittedAt: Date }>>`
  - `getMerchantForReview(merchantId): Promise<{ merchant: Merchant; venues: Venue[] }>`
  - `approveMerchant(merchantId, adminClerkId): Promise<void>`
  - `rejectMerchant(merchantId, adminClerkId, reason: string): Promise<void>`

- [ ] **Step 1: Write the failing test**

Create `tests/integration/merchants/admin.test.ts`:

```ts
import { describe, it, expect, beforeAll } from "vitest";
import { pool, db } from "@/server/db/client";
import { runMigrations } from "@/server/db/migrate";
import { merchants, venues } from "@/server/db/schema";
import { createDraftMerchant, updateMerchantIdentity, submitMerchant } from "@/server/merchants/merchant";
import { addVenue } from "@/server/merchants/venues";
import { approveMerchant, rejectMerchant, listPendingMerchants } from "@/server/merchants/admin";
import { eq } from "drizzle-orm";

beforeAll(async () => {
  await pool.query("CREATE EXTENSION IF NOT EXISTS postgis;");
  await runMigrations();
});

async function submittedMerchant() {
  const o = `user_a_${Math.random().toString(36).slice(2)}`;
  const m = await createDraftMerchant(o);
  await updateMerchantIdentity(o, { legalName: "Biz", contactEmail: "a@b.ro" });
  await addVenue(o, m.id, { name: "V", lat: 44.43, lng: 26.1 });
  await submitMerchant(o);
  return { o, id: m.id };
}

describe("admin review", () => {
  it("approve flips merchant→approved and its venues→live", async () => {
    const { id } = await submittedMerchant();
    expect((await listPendingMerchants()).some((r) => r.id === id)).toBe(true);
    await approveMerchant(id, "admin_1");
    const [m] = await db.select().from(merchants).where(eq(merchants.id, id));
    expect(m.status).toBe("approved");
    const vs = await db.select().from(venues).where(eq(venues.merchantId, id));
    expect(vs.every((v) => v.status === "live")).toBe(true);
  });

  it("reject sets reason; resubmit returns to pending_review and clears it", async () => {
    const { o, id } = await submittedMerchant();
    await rejectMerchant(id, "admin_1", "Address unclear");
    const [m1] = await db.select().from(merchants).where(eq(merchants.id, id));
    expect(m1.status).toBe("rejected");
    expect(m1.rejectionReason).toBe("Address unclear");
    const m2 = await submitMerchant(o);
    expect(m2.status).toBe("pending_review");
    expect(m2.rejectionReason).toBeNull();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm run test:int -- tests/integration/merchants/admin.test.ts`
Expected: FAIL — `@/server/merchants/admin` missing.

- [ ] **Step 3: Implement `admin.ts`**

Create `src/server/merchants/admin.ts`:

```ts
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { merchants, venues } from "@/server/db/schema";
import { recordAudit } from "@/server/audit/audit";
import { NotFoundError } from "@/server/authoring/errors";
import type { Merchant } from "./ownership";
import type { Venue } from "./venues";

export async function listPendingMerchants() {
  return db
    .select({
      id: merchants.id,
      legalName: merchants.legalName,
      contactEmail: merchants.contactEmail,
      submittedAt: merchants.updatedAt,
      venueCount: sql<number>`(select count(*)::int from ${venues} where ${venues.merchantId} = ${merchants.id})`,
    })
    .from(merchants)
    .where(eq(merchants.status, "pending_review"));
}

export async function getMerchantForReview(merchantId: string): Promise<{ merchant: Merchant; venues: Venue[] }> {
  const [m] = await db.select().from(merchants).where(eq(merchants.id, merchantId));
  if (!m) throw new NotFoundError("merchant", merchantId);
  const vs = await db.select().from(venues).where(eq(venues.merchantId, merchantId));
  return { merchant: m, venues: vs };
}

export async function approveMerchant(merchantId: string, adminClerkId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const [m] = await tx
      .update(merchants)
      .set({ status: "approved", rejectionReason: null, updatedAt: new Date() })
      .where(and(eq(merchants.id, merchantId), eq(merchants.status, "pending_review")))
      .returning({ id: merchants.id });
    if (!m) throw new NotFoundError("pending merchant", merchantId);
    await tx.update(venues).set({ status: "live" }).where(eq(venues.merchantId, merchantId));
    await recordAudit(
      { actorClerkId: adminClerkId, action: "merchant.approved", entityType: "merchant", entityId: merchantId },
      tx,
    );
  });
}

export async function rejectMerchant(merchantId: string, adminClerkId: string, reason: string): Promise<void> {
  const [m] = await db
    .update(merchants)
    .set({ status: "rejected", rejectionReason: reason.trim() || "Rejected", updatedAt: new Date() })
    .where(and(eq(merchants.id, merchantId), eq(merchants.status, "pending_review")))
    .returning({ id: merchants.id });
  if (!m) throw new NotFoundError("pending merchant", merchantId);
  await recordAudit({
    actorClerkId: adminClerkId,
    action: "merchant.rejected",
    entityType: "merchant",
    entityId: merchantId,
    metadata: { reason },
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm run test:int -- tests/integration/merchants/admin.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/merchants/admin.ts tests/integration/merchants/admin.test.ts
git commit -m "feat(merchants): admin approve/reject review accessors"
```

---

### Task 5: Merchant server actions + status-gated page shell

**Files:**
- Create: `src/app/(merchant)/merchant/actions.ts`
- Modify (replace): `src/app/(merchant)/merchant/page.tsx`
- Create: `src/components/merchant/merchant-status-screens.tsx` (pending + approved screens)

**Interfaces:**
- Consumes: all `src/server/merchants/*` accessors; `getCurrentUser` from `@/server/auth/roles`.
- Produces (server actions, all `"use server"`):
  - `saveIdentityAction(patch: IdentityPatch): Promise<MerchantActionResult>`
  - `addVenueAction(input: VenueInput): Promise<VenueListResult>`
  - `updateVenueAction(venueId: string, patch: Partial<VenueInput>): Promise<VenueListResult>`
  - `removeVenueAction(venueId: string): Promise<VenueListResult>`
  - `submitMerchantAction(): Promise<MerchantActionResult>`
  - Result types: `MerchantActionResult = { ok: true } | { ok: false; error: string }`; `VenueListResult = { ok: true; venues: Venue[] } | { ok: false; error: string }`
- `page.tsx` produces no exported symbol used elsewhere; it renders the wizard (Task 6/7) or status screens.

- [ ] **Step 1: Implement the actions**

Create `src/app/(merchant)/merchant/actions.ts`:

```ts
"use server";

import { getCurrentUser } from "@/server/auth/roles";
import { createDraftMerchant, updateMerchantIdentity, submitMerchant, getMerchantForOwner, type IdentityPatch } from "@/server/merchants/merchant";
import { addVenue, updateVenue, removeVenue, listVenues, type VenueInput, type Venue } from "@/server/merchants/venues";

export type MerchantActionResult = { ok: true } | { ok: false; error: string };
export type VenueListResult = { ok: true; venues: Venue[] } | { ok: false; error: string };

async function ownerOrThrow(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Not signed in");
  return user.clerkId;
}

async function merchantId(clerkId: string): Promise<string> {
  const m = (await getMerchantForOwner(clerkId)) ?? (await createDraftMerchant(clerkId));
  return m.id;
}

export async function saveIdentityAction(patch: IdentityPatch): Promise<MerchantActionResult> {
  try {
    await updateMerchantIdentity(await ownerOrThrow(), patch);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Save failed" };
  }
}

export async function addVenueAction(input: VenueInput): Promise<VenueListResult> {
  try {
    const clerkId = await ownerOrThrow();
    const id = await merchantId(clerkId);
    await addVenue(clerkId, id, input);
    return { ok: true, venues: await listVenues(id) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Add venue failed" };
  }
}

export async function updateVenueAction(venueId: string, patch: Partial<VenueInput>): Promise<VenueListResult> {
  try {
    const clerkId = await ownerOrThrow();
    await updateVenue(clerkId, venueId, patch);
    return { ok: true, venues: await listVenues(await merchantId(clerkId)) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Update venue failed" };
  }
}

export async function removeVenueAction(venueId: string): Promise<VenueListResult> {
  try {
    const clerkId = await ownerOrThrow();
    await removeVenue(clerkId, venueId);
    return { ok: true, venues: await listVenues(await merchantId(clerkId)) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Remove venue failed" };
  }
}

export async function submitMerchantAction(): Promise<MerchantActionResult> {
  try {
    await submitMerchant(await ownerOrThrow());
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Submit failed" };
  }
}
```

- [ ] **Step 2: Implement the status screens**

Create `src/components/merchant/merchant-status-screens.tsx`:

```tsx
import { Clock, CheckCircle2 } from "lucide-react";
import { PageHead } from "@/components/dashboard/widgets";

export function PendingScreen() {
  return (
    <>
      <PageHead eyebrow="Merchant Portal" title="Submitted for review" subtitle="We'll email you when it's approved." />
      <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-5">
        <Clock className="size-6 text-primary" />
        <p className="text-sm text-muted-foreground">
          Your business is in the admin review queue. Once approved, your venues go live and you can build offers.
        </p>
      </div>
    </>
  );
}

export function ApprovedScreen({ name }: { name: string }) {
  return (
    <>
      <PageHead eyebrow="Merchant Portal" title={name || "Your business"} subtitle="You're live." />
      <div className="flex items-center gap-3 rounded-lg border border-success/40 bg-success/10 p-5">
        <CheckCircle2 className="size-6 text-success" />
        <p className="text-sm text-foreground/90">Approved. Offers and analytics are coming in the next release.</p>
      </div>
    </>
  );
}
```

- [ ] **Step 3: Replace `page.tsx` with status branching**

Replace `src/app/(merchant)/merchant/page.tsx` entirely:

```tsx
import { getCurrentUser } from "@/server/auth/roles";
import { getMerchantForOwner } from "@/server/merchants/merchant";
import { listVenues } from "@/server/merchants/venues";
import { OnboardingWizard } from "@/components/merchant/onboarding-wizard";
import { PendingScreen, ApprovedScreen } from "@/components/merchant/merchant-status-screens";

export default async function MerchantPage() {
  const user = await getCurrentUser();
  const merchant = user ? await getMerchantForOwner(user.clerkId) : null;

  if (merchant?.status === "pending_review") return <PendingScreen />;
  if (merchant?.status === "approved") return <ApprovedScreen name={merchant.legalName ?? ""} />;

  const venues = merchant ? await listVenues(merchant.id) : [];
  return (
    <OnboardingWizard
      identity={{
        legalName: merchant?.legalName ?? "",
        vatId: merchant?.vatId ?? "",
        contactEmail: merchant?.contactEmail ?? "",
        contactPhone: merchant?.contactPhone ?? "",
      }}
      venues={venues.map((v) => ({
        id: v.id, name: v.name, address: v.address ?? "", coords: [v.lat, v.lng], radiusM: v.radiusM,
        category: v.category ?? "", blurb: v.blurb ?? "", languages: v.languages,
      }))}
      rejectionReason={merchant?.status === "rejected" ? merchant.rejectionReason ?? null : null}
    />
  );
}
```

- [ ] **Step 4: Verify it compiles (wizard is built next task — temporary stub)**

Create a temporary stub so the app builds, to be replaced in Task 6. Create `src/components/merchant/onboarding-wizard.tsx`:

```tsx
"use client";
export function OnboardingWizard(_props: unknown) {
  return <div className="p-6 text-sm text-muted-foreground">Onboarding wizard — built in Task 6.</div>;
}
```

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "merchant" || echo "clean"`
Expected: `clean` (no merchant type errors).

- [ ] **Step 5: Commit**

```bash
git add "src/app/(merchant)/merchant/actions.ts" "src/app/(merchant)/merchant/page.tsx" src/components/merchant/
git commit -m "feat(merchant): status-gated page + onboarding server actions"
```

---

### Task 6: Onboarding wizard shell (identity + review/submit steps)

**Files:**
- Replace: `src/components/merchant/onboarding-wizard.tsx`
- Create: `src/components/merchant/wizard-types.ts`

**Interfaces:**
- Consumes: `saveIdentityAction`, `submitMerchantAction` from the route actions; `VenuesStep` (Task 7).
- Produces:
  - `wizard-types.ts`: `export type WizardVenue = { id: string; name: string; address: string; coords: [number, number]; radiusM: number; category: string; blurb: string; languages: string[] }`; `export type WizardIdentity = { legalName: string; vatId: string; contactEmail: string; contactPhone: string }`
  - `OnboardingWizard({ identity, venues, rejectionReason }): JSX` — drives a 3-step flow.

- [ ] **Step 1: Define shared types**

Create `src/components/merchant/wizard-types.ts`:

```ts
export type WizardIdentity = {
  legalName: string;
  vatId: string;
  contactEmail: string;
  contactPhone: string;
};

export type WizardVenue = {
  id: string;
  name: string;
  address: string;
  coords: [number, number]; // [lat, lng]
  radiusM: number;
  category: string;
  blurb: string;
  languages: string[];
};
```

- [ ] **Step 2: Implement the wizard shell**

Replace `src/components/merchant/onboarding-wizard.tsx`:

```tsx
"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Store, MapPin, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { PageHead } from "@/components/dashboard/widgets";
import { saveIdentityAction, submitMerchantAction } from "@/app/(merchant)/merchant/actions";
import { VenuesStep } from "./venues-step";
import type { WizardIdentity, WizardVenue } from "./wizard-types";

const STEPS = [
  { id: "identity", title: "Business", icon: Store },
  { id: "venues", title: "Venues", icon: MapPin },
  { id: "review", title: "Review", icon: ClipboardCheck },
] as const;

export function OnboardingWizard({
  identity: initialIdentity,
  venues: initialVenues,
  rejectionReason,
}: {
  identity: WizardIdentity;
  venues: WizardVenue[];
  rejectionReason: string | null;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [identity, setIdentity] = useState(initialIdentity);
  const [venues, setVenues] = useState(initialVenues);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const saveIdentity = (next: () => void) =>
    start(async () => {
      setError(null);
      const res = await saveIdentityAction(identity);
      if (res.ok) next();
      else setError(res.error);
    });

  const submit = () =>
    start(async () => {
      setError(null);
      const res = await submitMerchantAction();
      if (res.ok) router.refresh();
      else setError(res.error);
    });

  return (
    <>
      <PageHead eyebrow="Merchant Portal" title="Set up your business" subtitle="Identity → venues → submit for review." />

      {rejectionReason ? (
        <p className="mb-4 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-warning">
          Changes requested: {rejectionReason}
        </p>
      ) : null}

      {/* Stepper */}
      <div className="mb-5 flex items-center gap-2">
        {STEPS.map((s, i) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setStep(i)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium",
              i === step ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground",
            )}
          >
            <s.icon className="size-3.5" /> {s.title}
          </button>
        ))}
      </div>

      {step === 0 ? (
        <div className="flex max-w-md flex-col gap-4 rounded-lg border border-border bg-card p-5">
          <Field label="Legal business name *">
            <Input value={identity.legalName} onChange={(e) => setIdentity({ ...identity, legalName: e.target.value })} placeholder="Cărturești SRL" />
          </Field>
          <Field label="Registration / VAT">
            <Input value={identity.vatId} onChange={(e) => setIdentity({ ...identity, vatId: e.target.value })} placeholder="RO12345678" />
          </Field>
          <Field label="Contact email *">
            <Input type="email" value={identity.contactEmail} onChange={(e) => setIdentity({ ...identity, contactEmail: e.target.value })} placeholder="hello@business.ro" />
          </Field>
          <Field label="Contact phone">
            <Input value={identity.contactPhone} onChange={(e) => setIdentity({ ...identity, contactPhone: e.target.value })} placeholder="+40…" />
          </Field>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <Button
            onClick={() => saveIdentity(() => setStep(1))}
            disabled={pending || !identity.legalName.trim() || !identity.contactEmail.trim()}
          >
            {pending ? "Saving…" : "Continue"}
          </Button>
        </div>
      ) : null}

      {step === 1 ? (
        <VenuesStep
          venues={venues}
          onVenuesChange={setVenues}
          onBack={() => setStep(0)}
          onContinue={() => setStep(2)}
        />
      ) : null}

      {step === 2 ? (
        <div className="flex max-w-md flex-col gap-4 rounded-lg border border-border bg-card p-5">
          <h3 className="text-lg text-heading">Review & submit</h3>
          <p className="text-sm text-muted-foreground">{identity.legalName} · {identity.contactEmail}</p>
          <ul className="space-y-1 text-sm">
            {venues.map((v) => (
              <li key={v.id} className="text-foreground/90">📍 {v.name} — {v.radiusM}m radius</li>
            ))}
          </ul>
          {error ? <p className="text-sm text-destructive">{error}</p> : null}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setStep(1)} disabled={pending}>Back</Button>
            <Button onClick={submit} disabled={pending || venues.length === 0}>
              {pending ? "Submitting…" : "Submit for review"}
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
```

- [ ] **Step 3: Verify it compiles (VenuesStep stub for now)**

Create a temporary stub `src/components/merchant/venues-step.tsx`:

```tsx
"use client";
import type { WizardVenue } from "./wizard-types";
export function VenuesStep(_props: {
  venues: WizardVenue[];
  onVenuesChange: (v: WizardVenue[]) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  return <div className="p-4 text-sm text-muted-foreground">Venues step — built in Task 7.</div>;
}
```

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "merchant" || echo "clean"`
Expected: `clean`.

- [ ] **Step 4: Commit**

```bash
git add src/components/merchant/
git commit -m "feat(merchant): onboarding wizard shell (identity + review)"
```

---

### Task 7: Venues step — multi-venue manager with map pin + radius

**Files:**
- Replace: `src/components/merchant/venues-step.tsx`

**Interfaces:**
- Consumes: `addVenueAction`, `updateVenueAction`, `removeVenueAction` from route actions; `MapCanvas` from `@/components/map/MapCanvas`; `circlePolygon`/`boundsOf` from `@/components/map/geo`; `Marker`, `Source`, `Layer` from `react-map-gl/mapbox`; `WizardVenue`.
- Produces: `VenuesStep({ venues, onVenuesChange, onBack, onContinue })`.

- [ ] **Step 1: Implement the venues step**

Replace `src/components/merchant/venues-step.tsx`:

```tsx
"use client";

import { useMemo, useState, useTransition } from "react";
import { Marker, Source, Layer } from "react-map-gl/mapbox";
import Image from "next/image";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { MapCanvas } from "@/components/map/MapCanvas";
import { circlePolygon } from "@/components/map/geo";
import { addVenueAction, updateVenueAction, removeVenueAction } from "@/app/(merchant)/merchant/actions";
import type { WizardVenue } from "./wizard-types";

const BRAND = "#d9ac55";
const BUCHAREST: [number, number] = [44.4268, 26.1025];

export function VenuesStep({
  venues,
  onVenuesChange,
  onBack,
  onContinue,
}: {
  venues: WizardVenue[];
  onVenuesChange: (v: WizardVenue[]) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  const [activeId, setActiveId] = useState<string | null>(venues[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const active = venues.find((v) => v.id === activeId) ?? null;
  const center = active?.coords ?? venues[0]?.coords ?? BUCHAREST;

  const ring = useMemo(
    () => (active ? circlePolygon(active.coords, active.radiusM) : null),
    [active],
  );

  const addAt = (coords: [number, number]) =>
    start(async () => {
      setError(null);
      const res = await addVenueAction({ name: "New venue", lat: coords[0], lng: coords[1], radiusM: 120 });
      if (!res.ok) return setError(res.error);
      onVenuesChange(toWizard(res.venues));
      setActiveId(res.venues[res.venues.length - 1]?.id ?? null);
    });

  const patchActive = (patch: Partial<WizardVenue>) => {
    if (!active) return;
    // optimistic local update
    onVenuesChange(venues.map((v) => (v.id === active.id ? { ...v, ...patch } : v)));
    start(async () => {
      const res = await updateVenueAction(active.id, {
        name: patch.name,
        address: patch.address,
        lat: patch.coords?.[0],
        lng: patch.coords?.[1],
        radiusM: patch.radiusM,
        category: patch.category,
        blurb: patch.blurb,
        languages: patch.languages,
      });
      if (!res.ok) setError(res.error);
      else onVenuesChange(toWizard(res.venues));
    });
  };

  const remove = (id: string) =>
    start(async () => {
      const res = await removeVenueAction(id);
      if (!res.ok) return setError(res.error);
      onVenuesChange(toWizard(res.venues));
      if (activeId === id) setActiveId(res.venues[0]?.id ?? null);
    });

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_2fr]">
      {/* Left: venue list + active editor */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg text-heading">Venues</h3>
          <Button size="sm" variant="outline" onClick={() => addAt(center)} disabled={pending}>
            <Plus className="size-4" /> Add venue
          </Button>
        </div>

        <ul className="space-y-1.5">
          {venues.map((v) => (
            <li
              key={v.id}
              className={`flex items-center justify-between rounded-md border px-3 py-2 ${v.id === activeId ? "border-primary bg-primary/10" : "border-border"}`}
            >
              <button type="button" className="flex-1 truncate text-left text-sm" onClick={() => setActiveId(v.id)}>
                {v.name || "Untitled venue"}
              </button>
              <button type="button" onClick={() => remove(v.id)} disabled={pending} aria-label="Remove venue" className="text-muted-foreground hover:text-destructive">
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
          {venues.length === 0 ? <li className="text-sm text-muted-foreground">No venues yet — click a point on the map or "Add venue".</li> : null}
        </ul>

        {active ? (
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
            <Field label="Venue name *"><Input value={active.name} onChange={(e) => patchActive({ name: e.target.value })} /></Field>
            <Field label="Address"><Input value={active.address} onChange={(e) => patchActive({ address: e.target.value })} placeholder="Str. Lipscani 55" /></Field>
            <Field label="Category"><Input value={active.category} onChange={(e) => patchActive({ category: e.target.value })} placeholder="café, bookshop…" /></Field>
            <Field label={`Radius · ${active.radiusM}m`}>
              <Slider min={30} max={500} step={10} value={[active.radiusM]} onValueChange={([r]) => patchActive({ radiusM: r })} className="py-2.5" />
            </Field>
            <Field label="Blurb"><Input value={active.blurb} onChange={(e) => patchActive({ blurb: e.target.value })} placeholder="A line players will see" /></Field>
          </div>
        ) : null}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="flex gap-2">
          <Button variant="outline" onClick={onBack} disabled={pending}>Back</Button>
          <Button onClick={onContinue} disabled={pending || venues.length === 0}>Continue</Button>
        </div>
      </div>

      {/* Right: map — click to place; drag the active pin to move it */}
      <div className="relative min-h-[420px] overflow-hidden rounded-lg border border-border">
        <MapCanvas
          initialViewState={{ longitude: center[1], latitude: center[0], zoom: 13 }}
          style={{ width: "100%", height: "100%", minHeight: 420 }}
          onClick={(e) => addAt([e.lngLat.lat, e.lngLat.lng])}
        >
          {ring ? (
            <Source id="venue-ring" type="geojson" data={ring}>
              <Layer id="venue-ring-fill" type="fill" paint={{ "fill-color": BRAND, "fill-opacity": 0.08 }} />
              <Layer id="venue-ring-line" type="line" paint={{ "line-color": BRAND, "line-width": 1.5, "line-dasharray": [2, 2] }} />
            </Source>
          ) : null}
          {venues.map((v) => (
            <Marker
              key={v.id}
              longitude={v.coords[1]}
              latitude={v.coords[0]}
              anchor="bottom"
              draggable={v.id === activeId}
              onDragEnd={(e) => patchActive({ coords: [e.lngLat.lat, e.lngLat.lng] })}
            >
              <button type="button" onClick={() => setActiveId(v.id)} className={v.id === activeId ? "scale-110" : "opacity-70"}>
                <Image src="/brand/veil-marker.svg" alt="" width={22} height={30} priority />
              </button>
            </Marker>
          ))}
        </MapCanvas>
      </div>
    </div>
  );
}

function toWizard(rows: Array<{ id: string; name: string; address: string | null; lat: number; lng: number; radiusM: number; category: string | null; blurb: string | null; languages: string[] }>): WizardVenue[] {
  return rows.map((v) => ({
    id: v.id, name: v.name, address: v.address ?? "", coords: [v.lat, v.lng], radiusM: v.radiusM,
    category: v.category ?? "", blurb: v.blurb ?? "", languages: v.languages,
  }));
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
```

- [ ] **Step 2: Verify it compiles**

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "merchant|venues-step" || echo "clean"`
Expected: `clean`.

- [ ] **Step 3: Manual smoke test**

Run the dev server, sign in as a merchant (pick "merchant" at `/onboarding`), go to `/merchant`: enter identity → continue → click the map to drop a venue, drag the pin, adjust radius, add a second venue → continue → submit. Confirm the page then shows the "Submitted for review" screen. Reload `/merchant` and confirm it stays on the pending screen (persistence).

- [ ] **Step 4: Commit**

```bash
git add src/components/merchant/venues-step.tsx
git commit -m "feat(merchant): multi-venue map step (pin + radius)"
```

---

### Task 8: Admin merchant review queue

**Files:**
- Create: `src/app/(admin)/admin/merchants/page.tsx`
- Create: `src/app/(admin)/admin/merchants/[id]/page.tsx`
- Create: `src/app/(admin)/admin/merchants/actions.ts`
- Create: `src/components/merchant/admin-review.tsx` (client: approve/reject buttons + map)

**Interfaces:**
- Consumes: `listPendingMerchants`, `getMerchantForReview`, `approveMerchant`, `rejectMerchant`; `requireRole("admin")` from `@/server/auth/roles`; `MapCanvas`, `circlePolygon`, `boundsOf`.
- Produces: `approveAction(merchantId)`, `rejectAction(merchantId, reason)` server actions returning `{ ok: true } | { ok: false; error }`.

- [ ] **Step 1: Implement the admin actions**

Create `src/app/(admin)/admin/merchants/actions.ts`:

```ts
"use server";

import { requireRole } from "@/server/auth/roles";
import { approveMerchant, rejectMerchant } from "@/server/merchants/admin";

export type AdminResult = { ok: true } | { ok: false; error: string };

export async function approveAction(merchantId: string): Promise<AdminResult> {
  try {
    const admin = await requireRole("admin");
    await approveMerchant(merchantId, admin.clerkId);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Approve failed" };
  }
}

export async function rejectAction(merchantId: string, reason: string): Promise<AdminResult> {
  try {
    const admin = await requireRole("admin");
    await rejectMerchant(merchantId, admin.clerkId, reason);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Reject failed" };
  }
}
```

- [ ] **Step 2: Implement the queue page**

Create `src/app/(admin)/admin/merchants/page.tsx`:

```tsx
import Link from "next/link";
import { listPendingMerchants } from "@/server/merchants/admin";
import { Table, TableBody, TableCell, TableRow } from "@/components/ui/table";
import { DashCard, PageHead } from "@/components/dashboard/widgets";

export default async function AdminMerchantsPage() {
  const rows = await listPendingMerchants();
  return (
    <>
      <PageHead eyebrow="Admin" title="Merchant review" subtitle={`${rows.length} awaiting approval`} />
      <DashCard title="Pending merchants" padded={false}>
        <Table>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id}>
                <TableCell>
                  <Link href={`/admin/merchants/${r.id}`} className="font-serif text-heading hover:text-primary">
                    {r.legalName ?? "Unnamed business"}
                  </Link>
                  <div className="text-xs text-muted-foreground">{r.contactEmail} · {r.venueCount} venue(s)</div>
                </TableCell>
              </TableRow>
            ))}
            {rows.length === 0 ? (
              <TableRow><TableCell className="text-sm text-muted-foreground">Queue is empty.</TableCell></TableRow>
            ) : null}
          </TableBody>
        </Table>
      </DashCard>
    </>
  );
}
```

- [ ] **Step 3: Implement the detail page**

Create `src/app/(admin)/admin/merchants/[id]/page.tsx`:

```tsx
import { notFound } from "next/navigation";
import { getMerchantForReview } from "@/server/merchants/admin";
import { PageHead } from "@/components/dashboard/widgets";
import { AdminReview } from "@/components/merchant/admin-review";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let data;
  try {
    data = await getMerchantForReview(id);
  } catch {
    notFound();
  }
  const { merchant, venues } = data;
  return (
    <>
      <PageHead eyebrow="Admin · Merchant review" title={merchant.legalName ?? "Unnamed business"} subtitle={merchant.contactEmail ?? ""} />
      <AdminReview
        merchantId={merchant.id}
        vatId={merchant.vatId}
        contactPhone={merchant.contactPhone}
        venues={venues.map((v) => ({ id: v.id, name: v.name, address: v.address, coords: [v.lat, v.lng] as [number, number], radiusM: v.radiusM }))}
      />
    </>
  );
}
```

- [ ] **Step 4: Implement the review client component**

Create `src/components/merchant/admin-review.tsx`:

```tsx
"use client";

import { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Marker, Source, Layer } from "react-map-gl/mapbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MapCanvas } from "@/components/map/MapCanvas";
import { circlePolygon, boundsOf } from "@/components/map/geo";
import { approveAction, rejectAction } from "@/app/(admin)/admin/merchants/actions";

const BRAND = "#d9ac55";
type V = { id: string; name: string; address: string | null; coords: [number, number]; radiusM: number };

export function AdminReview({ merchantId, vatId, contactPhone, venues }: {
  merchantId: string;
  vatId: string | null;
  contactPhone: string | null;
  venues: V[];
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const center = venues[0]?.coords ?? [44.4268, 26.1025];

  const rings = useMemo(() => venues.map((v) => ({ id: v.id, ring: circlePolygon(v.coords, v.radiusM) })), [venues]);

  const approve = () => start(async () => {
    setError(null);
    const res = await approveAction(merchantId);
    if (res.ok) router.push("/admin/merchants");
    else setError(res.error);
  });
  const reject = () => start(async () => {
    setError(null);
    const res = await rejectAction(merchantId, reason);
    if (res.ok) router.push("/admin/merchants");
    else setError(res.error);
  });

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_2fr]">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">VAT: {vatId || "—"} · Phone: {contactPhone || "—"}</p>
        <ul className="space-y-1.5 text-sm">
          {venues.map((v) => (
            <li key={v.id} className="rounded-md border border-border px-3 py-2">
              <div className="font-medium text-heading">{v.name}</div>
              <div className="text-xs text-muted-foreground">{v.address || "no address"} · {v.radiusM}m</div>
            </li>
          ))}
        </ul>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {rejecting ? (
          <div className="flex flex-col gap-2">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for rejection" />
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setRejecting(false)} disabled={pending}>Cancel</Button>
              <Button variant="destructive" onClick={reject} disabled={pending || !reason.trim()}>Confirm reject</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button onClick={approve} disabled={pending}>Approve</Button>
            <Button variant="outline" onClick={() => setRejecting(true)} disabled={pending}>Reject</Button>
          </div>
        )}
      </div>

      <div className="relative min-h-[420px] overflow-hidden rounded-lg border border-border">
        <MapCanvas
          initialViewState={{ longitude: center[1], latitude: center[0], zoom: 12 }}
          style={{ width: "100%", height: "100%", minHeight: 420 }}
          onLoad={(e) => {
            const b = boundsOf(venues.map((v) => v.coords));
            if (b) (e.target as unknown as { fitBounds: (b: unknown, o?: unknown) => void }).fitBounds(b, { padding: 60, maxZoom: 15 });
          }}
        >
          {rings.map(({ id, ring }) => (
            <Source key={id} id={`ring-${id}`} type="geojson" data={ring}>
              <Layer id={`ring-fill-${id}`} type="fill" paint={{ "fill-color": BRAND, "fill-opacity": 0.08 }} />
              <Layer id={`ring-line-${id}`} type="line" paint={{ "line-color": BRAND, "line-width": 1.5 }} />
            </Source>
          ))}
          {venues.map((v) => (
            <Marker key={v.id} longitude={v.coords[1]} latitude={v.coords[0]} anchor="center">
              <span className="block size-3 rounded-full border-2 border-white" style={{ background: BRAND }} />
            </Marker>
          ))}
        </MapCanvas>
      </div>
    </div>
  );
}
```

- [ ] **Step 5: Verify it compiles**

Run: `npx tsc --noEmit -p tsconfig.json 2>&1 | grep -E "admin/merchants|admin-review" || echo "clean"`
Expected: `clean`.

- [ ] **Step 6: Manual smoke test**

As an admin user, visit `/admin/merchants`: the merchant submitted in Task 7 appears. Open it, see venues on the map, click **Approve** → it leaves the queue. Sign back in as that merchant and confirm `/merchant` now shows the **Approved** screen. Repeat with **Reject** (with a reason) and confirm the merchant sees the rejection banner on the wizard and can resubmit.

- [ ] **Step 7: Commit**

```bash
git add "src/app/(admin)/admin/merchants" src/components/merchant/admin-review.tsx
git commit -m "feat(admin): merchant review queue (approve/reject)"
```

---

## Self-Review notes (coverage)

- Spec §3 data model → Task 1. §4 server layer → Tasks 2–4 (+ actions in 5/8). §5 merchant UI/status gating → Tasks 5–7. §6 admin queue → Task 8. §7 routing/roles → existing gates (no new middleware). §8 testing → integration tests in Tasks 1–4.
- Deferred items (logo/hours/photos, offers, scanner, Stripe) appear in no task — correct.
- Type continuity: `WizardVenue`/`WizardIdentity` defined in Task 6 and consumed in Tasks 6–7; `VenueInput`/`Venue` from Task 3 consumed by Tasks 5/8; action result types defined where produced.
