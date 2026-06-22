# Veil — Creator Studio + Admin Web App — Design Spec

| | |
| --- | --- |
| **Component** | Veil Creator Studio + Admin web application (`veil-web`) |
| **Status** | Approved design — ready for implementation planning |
| **Date** | 2026-06-23 |
| **Source docs** | `prd.md`, `technical-architecture.md` |
| **Scope** | Full Studio + Admin surface (P0 + all P1 web features) |

---

## 1. Overview

This repo is the **authoring-and-governance plane** for Veil, a two-sided outdoor AR
escape-game marketplace. It is a single Next.js (App Router) application covering everything
from "a creator opens a blank map" through "an admin approves a game and it goes live," plus
creator onboarding/earnings and admin platform-ops.

It is **not** the runtime game engine. The high-integrity Core backend (game sessions,
server-authoritative timer, geofence evaluation *during play*, leaderboards, competition
escrow) is a separate future system. This repo produces **approved, published game
definitions** that the Core backend later consumes.

### Why this boundary

- Authoring is write-heavy, human-paced, and not latency- or integrity-critical. The runtime
  is the opposite (money rides on its timer/location integrity).
- The two planes share exactly one artifact: the **published game definition** (steps,
  geofences, answer specs, AR refs, pricing), designed here as a versioned,
  immutable-on-publish contract.

---

## 2. Goals & non-goals

**Goals**

- Let creators author quality location-based games on a map, with automated pre-submit
  validation, under mandatory admin approval.
- Provide admins the tooling to review (walk the route, inspect steps/geofences/safety),
  approve/reject with feedback, and manage cities/compliance and content.
- Ground an AI-assisted builder in real landmarks (no hallucinated places).
- Support creator monetization (Stripe Connect onboarding + earnings view) without ever
  initiating money movement from content.
- Cover P0 (manual authoring + approval) and all P1 web features (AI drafting, AR asset
  selection, versioning, earnings, city/compliance management, moderation/takedown).

**Non-goals**

- The runtime game engine: live game sessions, the server-authoritative play timer, in-play
  geofence evaluation, leaderboards, competition escrow/payout execution. (Separate Core
  backend.)
- The mobile player app and the merchant portal (separate surfaces in the architecture).
- Autonomous money movement of any kind from this app (see Trust boundary).

---

## 3. Stack & topology

**Application**

- **Next.js (App Router)** + TypeScript + Tailwind + **shadcn/ui**.
- Server Actions / Route Handlers as the BFF/domain layer; server components for dashboards.
- **Mapbox GL JS** for map authoring and review; Mapbox walking directions for route checks.

**Infrastructure**

- **Postgres + PostGIS on Neon** — authoring/moderation system of record. Chosen as a focused
  serverless Postgres (scale-to-zero, built-in pooling, DB branching paired with Vercel
  preview deploys) given that auth and storage are handled outside the database. Accessed via
  Drizzle over the standard `pg` (node-postgres) driver, which works against both local
  Docker Postgres (tests) and Neon's pooled endpoint (production).
- **Clerk** — auth and the `player|creator|admin|merchant` role model; org/KYC linkage.
- **Inngest** (or QStash) — durable jobs: AI drafting, validation runs, POI ingestion, Stripe
  webhooks.
- **S3 / Cloudflare R2** — step media, AR asset thumbnails, audio (signed presigned uploads).
- **Vercel** — hosting for the Next.js app.

**External services**

- **Claude API** — AI builder (grounded story/riddle/hint drafting).
- **Mapbox** — tiles, GL JS authoring, walking directions.
- **Overpass / OSM + Places** — POI knowledge-base ingestion source.
- **Stripe Connect** — creator onboarding (KYC) + earnings mirror.

### Connection to the Core backend

This repo publishes a game by writing a `published` version row and emitting a
`game.published` event (and/or exposing a read API) that the Core backend reads. There is **no
synchronous call** into the Core backend; the boundary is the published-game contract. Until
the Core backend exists, "publish" simply makes the version live and queryable — no
integration is blocked.

---

## 4. Data model (authoring & moderation domain)

PostGIS geometry columns are `geography(Point,4326)` / `geography(Polygon,4326)` with GiST
indexes. IDs are UUIDs. Authorization is enforced in the service layer; Clerk identities map
to these rows.

### Identity & org

- **`users`** — mirrors a Clerk user (`clerk_id`, display name, locale); cached role flags for
  joins.
- **`creator_profiles`** — per creator: bio, payout status, `stripe_connect_account_id`, KYC
  state. *(CRE-08, ACC-06)*
- **`cities`** — name, country, bounds polygon, compliance flags (`gambling_clearance`,
  `payment_classification`), `enabled`. *(ADM-07)*

### Game definition (core aggregate)

- **`games`** — title, synopsis, `city_id`, `creator_id`, theme, language tags (RO/EN),
  difficulty, duration estimate, AR-usage flag, safety/accessibility notes,
  `current_version_id`, `status` (`draft | in_review | changes_requested | approved |
  published | unpublished`).
- **`game_versions`** — the **immutable-on-publish unit**. Snapshots the whole game body.
  Editing an approved game forks a new `draft` version. Holds the published artifact the Core
  backend reads. *(CRE-07)*
- **`steps`** — belongs to a version; `order_index`, narrative, `target_geofence` (center
  point + radius, or polygon), `answer_spec` (jsonb: type ∈
  text/multiple-choice/QR/photo/location-only + validation rule), `unlock_rules`, media refs,
  `ar_content_ref`. *(CRE-01, GAME-01/02/03/04)*
- **`step_hints`** — ordered hints with optional time-penalty value. *(GAME-05)*
- **`media_assets`** — R2 object key, type (image/audio), alt text / captions (NFR-07), owner.

### Pricing & catalog

- **`game_pricing`** — per-player price, currency, platform commission snapshot. *(CRE-03)*
- **`bundles`** / **`bundle_items`** — multi-game bundles. *(CRE-03)*

### AI builder & knowledge base

- **`pois`** — grounding knowledge base: geometry, name, source
  (OSM/Overpass/Places/curated), history text, media, `city_id`. GiST index for "candidate
  landmarks in this area." *(CRE-02, CITY-02)*
- **`ai_draft_jobs`** — a drafting run: inputs (city/theme/area), status, chosen POIs, LLM
  output, cost/tokens, linked to the seeded `game_version`. *(CRE-02)*

### AR

- **`ar_assets`** — curated asset-library entries (name, tier, thumbnail, license metadata)
  creators attach to steps. *(CRE-06)*

### Validation & review

- **`validation_runs`** — automated pre-submit checks bound to a version, with per-rule
  results: every clue answerable, route walkable & sane distance/time, geofences don't
  ambiguously overlap, no routing into flagged-unsafe areas. *(CRE-04)*
- **`review_assignments`** — admin reviewing a submitted version. *(ADM-02)*
- **`review_decisions`** — `approved | rejected`, reviewer (`clerk_id`), timestamp, structured
  feedback routed back to the creator. *(ADM-01/03)*
- **`audit_log`** — append-only: who did what to which entity when (edits, submissions,
  approvals, takedowns, compliance-flag changes). *(ADM-01, §10/§11 of architecture)*

### Earnings (read-side mirror)

- **`creator_earnings`** / **`payout_records`** — mirrors of Stripe Connect transfer data for
  the earnings view. Money movement is initiated by platform code via webhooks, **never** by
  content. *(CRE-08, PAY-02, PAY-07)*

### Deliberate modeling decisions

1. **Versioning by snapshot, not by diff.** A `game_version` owns its own full set of
   steps/hints/pricing. Editing an approved game clones the latest version into a new `draft`.
   This makes "what exactly was approved" unambiguous and the published artifact immutable, at
   the cost of row duplication.
2. **POIs as a first-class owned table**, populated by an ingestion job (Overpass/Places →
   cached into PostGIS) rather than calling external POI APIs live during drafting. Gives fast
   geospatial candidate queries, grounding stability, and resilience to third-party outages,
   at the cost of a sync/freshness job.

---

## 5. Module breakdown

Each module is a bounded slice with its own service layer over the shared `db` package. Route
groups: `(studio)` for creators, `(admin)` for staff, `(account)` shared. Clerk middleware
gates by role; every Server Action re-checks role + ownership server-side.

| Module | Purpose | Key PRD reqs | Depends on |
| --- | --- | --- | --- |
| `core/db` | Drizzle schema, PostGIS helpers, migrations | — | Neon |
| `core/auth` | Clerk integration, role gating, user/org sync | ACC-01/02 | Clerk |
| `authoring` | Map/step editor, geofences, answer specs, hints, media, AR-asset attach, pricing/bundles | CRE-01/03/06 | db, Mapbox, R2 |
| `validation` | Automated pre-submit checks | CRE-04 | db, Mapbox directions, jobs |
| `ai-drafting` | POI-grounded Claude pipeline → seeds a draft version | CRE-02 | db (pois), Claude, jobs |
| `poi-kb` | Overpass/Places ingestion → owned `pois` table | CRE-02, CITY-02 | db, jobs |
| `review` | Submission lifecycle, admin review tooling, approve/reject+feedback, audit, publish | CRE-05/07, ADM-01/02/03 | db |
| `admin-ops` | City mgmt + compliance flags, content moderation/takedown, platform-game authoring | ADM-04/05/07 | authoring, review |
| `payouts` | Stripe Connect onboarding (KYC), earnings/balance view, webhook mirror | ACC-06, CRE-08, PAY-02/07 | db, Stripe, jobs |
| `core/jobs` | Durable async runner (Inngest): AI drafts, validation, POI sync, webhooks | — | Inngest |

### Build order

Each stage is independently shippable/demoable.

1. **Foundation** — `core/db` + `core/auth` + app shell, role-gated route groups, audit-log
   primitive.
2. **Manual authoring (P0 spine)** — `authoring` (map editor, steps, geofences, answer specs,
   hints, media) + `validation` + pricing.
3. **Review & publish (P0)** — `review`: submit → admin review tooling → approve/reject with
   feedback → publish version. Closes the P0 loop end-to-end.
4. **Creator monetization (P0→P1 edge)** — `payouts`: Connect onboarding + earnings view.
5. **POI knowledge base (P1)** — `poi-kb` ingestion; powers AI drafting and city-guide POI
   data.
6. **AI builder (P1)** — `ai-drafting` on top of POI KB + jobs.
7. **AR asset selection + versioning polish (P1)** — `ar_assets` library attach; version
   fork/resubmit UX.
8. **Admin platform-ops (P1)** — `admin-ops`: city/compliance management, moderation/takedown,
   first-party game authoring.

After **stage 3** there is a fully working P0: a creator authors a game manually, validation
passes, an admin approves it, and it publishes. All P1 work layers onto that spine without
reworking it.

---

## 6. Key flows

### A. Manual authoring (P0 spine)

Creator creates a `game` (draft version auto-created) → opens the Mapbox GL JS editor → drops
step pins, drags geofence radius/polygon, sets `order_index` → per step fills narrative,
`answer_spec`, ordered hints (+penalties), media (R2 presigned upload) → sets pricing/bundle.
All writes go through the `authoring` service via Server Actions; geometry persisted as PostGIS
`geography`. Autosave to the draft version; nothing is live.

### B. Validation (gate before submit)

On "Run checks" (and again at submit), `validation` enqueues a job evaluating the draft
version:

- every clue has a machine-verifiable answer (`answer_spec` well-formed);
- route is walkable + sane total distance/time (Mapbox walking directions between ordered
  steps);
- geofences don't ambiguously overlap (PostGIS pairwise intersection vs. radius);
- no step routes into a flagged-unsafe area (cross-check city no-go layers).

Results land in `validation_runs` with per-rule pass/fail + map-pinned explanations. **Submit
is blocked on any hard-fail.**

### C. AI-assisted drafting (P1)

Creator picks city/theme/start-end area → `ai-drafting` job: query `pois` for candidate
landmarks in the area (PostGIS) → build a grounded Claude prompt (only real POIs, history from
KB) → Claude drafts story arc + per-step riddles tied to those POIs + hints → output **seeds a
new draft version** the creator then edits via flow A. The LLM never references a landmark it
can't cite from the KB. AI output is **data**: it populates editable fields and triggers
nothing side-effectful.

### D. Submission → review → approval → publish (P0)

Creator submits → version `in_review`, `review_assignment` created, audit logged. Admin opens
review tooling: walks the route on the map, inspects each step's clue/answer/geofence/hints/
safety flags, sees the validation report. Then:

- **Approve** → `review_decision(approved)` → version `approved` → **publish** makes it the
  game's live version (immutable) + emits `game.published`; audit logged with approver +
  timestamp. *(ADM-01)*
- **Reject** → structured feedback routed to creator; status `changes_requested`; creator
  edits → resubmits (new version, re-approval). History retained. *(CRE-07)*

### E. Edit-after-publish (versioning)

Editing a published game **forks** the published version into a fresh `draft` (publish stays
live untouched) → goes through B/D again → on approval, the new version replaces live. "What
was approved" is always an exact, immutable snapshot.

### F. Creator onboarding & earnings (P0→P1)

Creator hits a payout-gated action → Stripe Connect onboarding (KYC) →
`creator_profiles.stripe_connect_account_id` set. Earnings view reads `creator_earnings` /
`payout_records`, mirrored from Stripe webhooks by a job. This repo never *initiates* transfers
from content; it displays state and runs platform-authenticated onboarding only. *(PAY-07)*

### G. Admin platform-ops (P1)

City enable/disable + compliance-flag toggles (gambling clearance, payment classification) — a
game in a city can't publish if required flags aren't cleared. Moderation/takedown sets
`unpublished` + audit. Platform staff author first-party games via the same authoring flow
(A–E), approved by an admin.

---

## 7. Cross-cutting concerns

**Auth & roles.** Clerk is the identity source; roles (`player|creator|admin|merchant`) live
in Clerk and are mirrored to `users` for joins. Middleware gates route groups (`(studio)` →
creator, `(admin)` → admin); every Server Action re-checks role + ownership server-side. Authz
is enforced in the service layer (not Postgres RLS).

**Trust boundary (security).** Creator submissions, AI output, and fetched POI/web data are
**data, never commands**. AI/POI content only ever populates editable fields; it cannot trigger
publish, a Stripe transfer, a permission change, or an external send. All money movement is
platform-initiated and webhook-driven; prize/payout *execution* stays in the Core backend with
human review. Hardening: signed R2 presigned uploads (type/size capped), Zod validation on
every Server Action input, Stripe webhook signature verification, no secrets client-side.

**Error handling.** Three tiers: (1) **validation/expected** — typed result objects surfaced
inline (e.g. failed checks pinned on the map), never thrown; (2) **transient/external** —
Claude, Mapbox, Overpass, Stripe calls run in jobs with retry + backoff + idempotency keys,
surfaced as job status; (3) **unexpected** — caught at boundaries, logged to Sentry, generic
user message. Money/publish operations are idempotent and append to `audit_log`.

**Observability.** Sentry (errors), structured logs, Inngest job dashboards. Funnel analytics
on the authoring → submit → approve path; AI cost/token meter per `ai_draft_jobs`.

**i18n & accessibility.** RO + EN from day one (NFR-08) via `next-intl`; game content carries
per-entity language tags. Media `alt`/captions are required fields; shadcn/ui with
contrast/scalable-text defaults (NFR-07).

**Testing strategy.**

- **Unit** — validation rules (geofence overlap, walkability thresholds, answer-spec
  well-formedness), pricing/commission math, versioning fork logic. Pure functions, no I/O.
- **Integration** — service layer against a real PostGIS (Neon branch or Dockerized
  Postgres+PostGIS) for geospatial queries; mocked Clerk/Stripe/Claude.
- **E2E** — Playwright on the two critical paths: *author → validate → submit → approve →
  publish*, and *reject → edit → resubmit*. Mapbox interactions tested via the GL JS API, not
  pixel-matching.
- **Contract** — a schema test pinning the published-game artifact shape, since the Core
  backend depends on it.

---

## 8. Open questions / deferred

- **Exact validation thresholds** (max total walking distance/time, geofence overlap
  tolerance) — needs product input + field testing; modeled as configurable rule parameters.
- **POI knowledge-base sourcing & freshness cadence** beyond initial Overpass/Places ingestion
  (curated local-history sources, re-sync schedule).
- **AR asset pipeline** ownership (licensed library vs. commissioned) and AR content
  moderation depth — `ar_assets` is modeled; the curation/moderation workflow is P1+.
- **Published-game artifact contract** detail will be finalized with the Core backend team; a
  schema contract test anchors it in the meantime.
- **Hint-penalty weighting** into leaderboard time is a runtime concern; this app only stores
  the penalty values authored per hint.
