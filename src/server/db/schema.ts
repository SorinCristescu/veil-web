import { pgTable, uuid, text, jsonb, timestamp, check, boolean, integer, unique, doublePrecision, customType, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clerkId: text("clerk_id").notNull().unique(),
    displayName: text("display_name"),
    locale: text("locale").notNull().default("en"),
    role: text("role").notNull().default("player"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    check("users_role_check", sql`${t.role} IN ('player','creator','admin','merchant')`),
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
    currentVersionId: uuid("current_version_id"),
    coverMediaAssetId: uuid("cover_media_asset_id").references(() => mediaAssets.id),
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
