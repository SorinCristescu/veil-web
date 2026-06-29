import { pgTable, uuid, text, jsonb, timestamp, check, boolean, integer, unique, doublePrecision, customType, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clerkId: text("clerk_id").notNull().unique(),
    displayName: text("display_name"),
    locale: text("locale").notNull().default("en"),
    // Legacy single role, kept as a representative "primary" role for anything
    // still reading it. Authorization now uses `roles` (below).
    role: text("role").notNull().default("player"),
    // A user can hold several roles at once (player + creator + merchant).
    // Everyone is a player; `admin` is granted manually and implies all roles.
    roles: text("roles").array().notNull().default(["player"]),
    // Whether the user has completed first-time role onboarding.
    onboarded: boolean("onboarded").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("users_role_check", sql`${t.role} IN ('player','creator','admin','merchant')`),
    check(
      "users_roles_check",
      sql`${t.roles} <@ ARRAY['player','creator','admin','merchant']::text[]`,
    ),
  ],
);

export const auditLog = pgTable("audit_log", {
  id: uuid("id").primaryKey().defaultRandom(),
  actorClerkId: text("actor_clerk_id").notNull(),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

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
    // Sub-stage within the AI creation pipeline (e.g. "places", "route"); the
    // workspace derives the active phase/stage from status + this on load.
    currentStage: text("current_stage"),
    // The working GameSpec (jsonb) the AI pipeline reads/writes during creation.
    spec: jsonb("spec"),
    currentVersionId: uuid("current_version_id"),
    coverMediaAssetId: uuid("cover_media_asset_id").references(() => mediaAssets.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check(
      "games_status_check",
      // Admin/runtime statuses + the AI creation-pipeline state machine
      // (see Veil_Creator_Studio_and_Flow.md §5.3).
      sql`${t.status} IN (
        'draft','scouting','places_review','researching','routing','route_review',
        'story','story_review','steps','steps_review','media','merchants','localizing',
        'qa','ready','in_review','changes_requested','approved','published','unpublished','archived'
      )`,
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

// ── AI creation pipeline ──────────────────────────────────────────────────
// Candidate POIs from the Location Scout; later enriched (facts/features) and
// verified. The dossier jsonb carries facts[]/features[]/imagery[] with sourceIds.
export const places = pgTable(
  "places",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    lat: doublePrecision("lat").notNull(),
    lng: doublePrecision("lng").notNull(),
    geom: geographyPoint("geom").generatedAlwaysAs(
      sql`ST_SetSRID(ST_MakePoint(lng, lat),4326)::geography`,
    ),
    refs: jsonb("refs"), // {osmId,wikidataId,placeId}
    category: text("category"),
    storyPotential: doublePrecision("story_potential"),
    ord: integer("ord"),
    verification: text("verification").notNull().default("unverified"),
    dossier: jsonb("dossier"), // {facts[],features[],imagery[]}
    status: text("status").notNull().default("candidate"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("places_geom_gix").using("gist", t.geom),
    index("places_game_idx").on(t.gameId),
    check("places_verification_check", sql`${t.verification} IN ('unverified','data_verified','vision_verified','onsite_verified')`),
    check("places_status_check", sql`${t.status} IN ('candidate','approved','dropped')`),
  ],
);

// Provenance + cost per agent invocation.
export const agentRuns = pgTable("agent_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  gameId: uuid("game_id")
    .notNull()
    .references(() => games.id, { onDelete: "cascade" }),
  agent: text("agent").notNull(),
  model: text("model"),
  tokensIn: integer("tokens_in"),
  tokensOut: integer("tokens_out"),
  usd: doublePrecision("usd"),
  wrote: text("wrote"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// Human-in-the-loop gate decisions (audit + resumability).
export const checkpoints = pgTable(
  "checkpoints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    gameId: uuid("game_id")
      .notNull()
      .references(() => games.id, { onDelete: "cascade" }),
    gate: text("gate").notNull(),
    actor: text("actor").notNull(),
    action: text("action").notNull(),
    feedback: text("feedback"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("checkpoints_game_idx").on(t.gameId),
    check("checkpoints_action_check", sql`${t.action} IN ('approved','edited','rejected','auto_approved','changes_requested')`),
  ],
);

// Platform-wide place knowledge base. Research a real place ONCE (keyed by its
// stable OSM/Wikidata id) and reuse the cited dossier across every game + guide.
// `key` is "osm:<id>" or "wd:<Qid>"; the dossier holds facts[]/features[]/imagery[].
export const placeKnowledge = pgTable(
  "place_knowledge",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    key: text("key").notNull().unique(),
    osmId: text("osm_id"),
    wikidataId: text("wikidata_id"),
    name: text("name").notNull(),
    lat: doublePrecision("lat"),
    lng: doublePrecision("lng"),
    dossier: jsonb("dossier").notNull(), // {facts[],features[],imagery[]}
    source: text("source"),
    researchedAt: timestamp("researched_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("place_knowledge_wikidata_idx").on(t.wikidataId)],
);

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
