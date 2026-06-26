# Merchant Onboarding (no payments) — Design

| | |
|---|---|
| **Slice** | First slice of the Merchant flow: business onboarding through admin approval |
| **Scope** | `veil-web` (web only — the mobile scanner is a separate Expo app) |
| **Status** | Approved design — ready for implementation planning |
| **Parent doc** | `docs/ai-worflows/Veil_Merchant_Portal_and_Flow.md` (Flow A) |
| **Date** | 2026-06-26 |

## 1. Goal

A user who holds the `merchant` role can onboard their business end-to-end: enter
business identity, add one or more venues (each placed on a map with a pin + radius),
submit for review, and be **approved by an admin** so their venues become live. No
payments: Stripe/payouts are entirely out of scope, and there is no payout gate.

This slice delivers a working merchant entity and the admin approval gate. It does
**not** build offers, the game hint-link, redemptions, notifications, the mobile
scanner, or analytics — those are later slices.

## 2. Decisions (locked)

- **Ownership:** a merchant is owned by a single user via `ownerClerkId` — exactly
  like `games.creatorClerkId`. No Clerk Organizations, no team/multi-user. (Team is
  a later slice.)
- **Venue location:** **pin + radius** (PostGIS `geography(Point)` + `radiusM`),
  reusing the studio's existing map primitive — not a drawn polygon.
- **Wizard:** the onboarding wizard is a **full multi-venue manager** (add/edit/remove
  venues inline), not a single-venue form.
- **Admin approval:** a **dedicated merchant review queue** at `/admin/merchants`.
- **Deferred from identity/venue:** logo, opening hours, photos. They are R2/UI weight
  that does not affect the onboarding → approval state machine.
- **No Stripe, no payout-ready field, no payout gate.**

## 3. Data model

New Drizzle migration. Two tables only this slice. PostGIS `geom` is generated from
`lat`/`lng`, mirroring the existing `places` table.

### Enums
- `merchant_status`: `draft | pending_review | approved | rejected | suspended`
- `venue_status`: `draft | live | hidden`

### `merchants`
| column | type | notes |
|---|---|---|
| `id` | uuid pk | `gen_random_uuid()` |
| `ownerClerkId` | text not null | the owning user (indexed) |
| `legalName` | text | required to submit |
| `vatId` | text | optional (EU/RO registration/VAT) |
| `contactEmail` | text | required to submit |
| `contactPhone` | text | optional |
| `status` | `merchant_status` | default `draft` |
| `rejectionReason` | text | set on reject, cleared on resubmit |
| `createdAt` / `updatedAt` | timestamptz | `defaultNow()` |

A user has at most one merchant record: add a **unique index on `ownerClerkId`**
(safe since teams are deferred), and `createDraftMerchant` is idempotent.

### `venues`
| column | type | notes |
|---|---|---|
| `id` | uuid pk | |
| `merchantId` | uuid not null | → `merchants.id` `ON DELETE CASCADE` |
| `name` | text not null | |
| `address` | text | geocoded to the pin |
| `lat` / `lng` | double precision | the precise pin |
| `geom` | `geography(Point,4326)` | `generatedAlwaysAs ST_SetSRID(ST_MakePoint(lng,lat),4326)` |
| `radiusM` | integer | default `120`, clamped 30–500 in the action |
| `category` | text | |
| `blurb` | text | |
| `languages` | text[] | e.g. `['ro','en']` |
| `status` | `venue_status` | default `draft` |
| `createdAt` | timestamptz | |
| index | | `venues_merchant_idx` on `merchantId`; GIST on `geom` |

**Deferred tables (not created in this slice):** `offers`, `game_merchants`,
`redemptions`, `merchant_team`, `notifications`.

## 4. Server layer

New module `src/server/merchants/`, mirroring `src/server/authoring/`.

- **`ownership.ts`** — `assertOwnsMerchant(merchantId, clerkId)`; `getOwnedMerchant(merchantId, clerkId)`.
- **`merchant.ts`**
  - `getMerchantForOwner(clerkId)` → merchant or null
  - `createDraftMerchant(clerkId)` → creates the `draft` row (idempotent: returns existing)
  - `updateMerchantIdentity(clerkId, { legalName, vatId, contactEmail, contactPhone })`
  - `submitMerchant(clerkId)` — gate: `legalName` + `contactEmail` present AND ≥1 venue → `pending_review`; clears `rejectionReason`. Throws a typed error if the gate fails.
- **`venues.ts`**
  - `listVenues(merchantId)`
  - `addVenue(clerkId, input)` / `updateVenue(clerkId, venueId, patch)` / `removeVenue(clerkId, venueId)` (all ownership-guarded; `radiusM` clamped)
- **`admin.ts`** (admin-role only)
  - `listPendingMerchants()` → merchants in `pending_review` with venue counts
  - `getMerchantForReview(merchantId)` → merchant + venues
  - `approveMerchant(merchantId, adminClerkId)` → merchant `approved`, its venues `draft → live`; append `auditLog`
  - `rejectMerchant(merchantId, adminClerkId, reason)` → merchant `rejected` + reason; append `auditLog`

Server actions live in route-local `actions.ts` files (`/merchant`, `/admin/merchants`),
returning `{ ok: true, ... } | { ok: false, error }` result objects like the studio actions.

### State machines
- **Merchant:** `draft → (submit) → pending_review → (admin) → approved`; `pending_review → (admin reject) → rejected → (edit + resubmit) → pending_review`. `suspended` reserved, not exercised in this slice.
- **Venue:** `draft → (merchant approved) → live`. `hidden` reserved.

## 5. Merchant UI — `/merchant`

`/merchant` is already `RoleGate('merchant')`-wrapped via the existing layout. The page
reads `getMerchantForOwner(user.clerkId)` and branches on status:

- **none / `draft` / `rejected` →** the **Onboarding wizard** (rejected shows the
  rejection reason banner above it).
- **`pending_review` →** a **"Submitted — awaiting approval"** status screen.
- **`approved` →** a minimal **approved home** placeholder ("You're live — offers
  coming soon"). The full dashboard is a later slice; the existing static mockup is
  replaced by this status-aware page.

### Wizard (3 steps, persists as you go)
A client component driving server actions; each step writes immediately so progress
survives a reload.

1. **Business identity** — `legalName`*, `vatId`, `contactEmail`*, `contactPhone`.
   On continue → `createDraftMerchant` (if needed) + `updateMerchantIdentity`.
2. **Venues** (full manager) — a list of the merchant's venues with **Add venue** /
   edit / remove. Each venue editor: `name`*, `address` (geocoded via Mapbox →
   drops/moves the pin), a **`MapCanvas` with a draggable pin + radius slider**
   (radius drawn with the existing `circlePolygon` helper), `category`, `blurb`,
   `languages` (RO/EN toggles). At least one venue is required to advance.
3. **Review & submit** — read-only summary of identity + all venues on a single map
   (pins + radius circles) → **Submit** → `submitMerchant` → `pending_review`.

Reuses studio building blocks: `MapCanvas`, `circlePolygon`/`boundsOf` geo helpers,
the `?` FieldHint tooltip pattern, shadcn Inputs/Select/Slider, brand styling.

## 6. Admin UI — `/admin/merchants`

Under the existing admin gate.

- **Queue page** — table of `pending_review` merchants: business name, # venues,
  submitted-at. Row → detail.
- **Detail** — identity fields + all venues on a map (pins + radius circles) and as a
  list → **Approve** / **Reject** (reject opens a reason field). Approve and reject call
  the admin server actions and return to the queue.

## 7. Routing / roles

- `merchant` role is already grantable at `/onboarding`; `/merchant` already
  `RoleGate`-wrapped.
- `/admin/merchants` sits under the existing `(admin)` group / admin gate.
- No middleware changes required.

## 8. Testing

Vitest **integration tests** (`tests/integration/merchants/`), following
`tests/integration/authoring/`:

- State machine: `createDraft → updateIdentity → addVenue → submit` reaches
  `pending_review`; `submit` without a venue or without required identity **throws**.
- `approveMerchant` flips merchant→`approved` and venues→`live`.
- `rejectMerchant` sets `rejected` + reason; a subsequent `submit` returns to
  `pending_review` and clears the reason.
- Ownership: a non-owner calling venue/identity actions is rejected.

## 9. Out of scope (explicit)

Stripe/payments/payouts; offers and the offer builder; the game hint-link
(`game_merchants`); redemptions and the QR loop; notifications; the mobile scanner;
analytics dashboards; merchant teams/sub-accounts; logo/hours/photos uploads.
