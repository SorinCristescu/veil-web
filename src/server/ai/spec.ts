import { z } from "zod";

/**
 * GameSpec — the shared, versioned working document the AI creation pipeline
 * reads/writes (persisted in games.spec jsonb). Each agent fills a slice; slices
 * are optional because the spec grows stage by stage. Mirrors
 * docs/ai-worflows/Veil_AI_Game_Creation_Pipeline.md §2.
 */

export const VERIFY_STATUSES = ["unverified", "data_verified", "vision_verified", "onsite_verified"] as const;
export const verifyStatusSchema = z.enum(VERIFY_STATUSES);
export type VerifyStatus = z.infer<typeof verifyStatusSchema>;

/** The creation-pipeline state machine (subset of games.status). */
export const GAME_STAGES = [
  "draft", "scouting", "places_review", "researching", "routing", "route_review",
  "story", "story_review", "steps", "steps_review", "media", "merchants", "localizing",
  "qa", "ready", "in_review", "changes_requested", "approved", "published", "unpublished", "archived",
] as const;
export const gameStageSchema = z.enum(GAME_STAGES);
export type GameStage = z.infer<typeof gameStageSchema>;

const coord = z.tuple([z.number(), z.number()]); // [lat, lng]

export const areaSchema = z.object({
  center: coord.optional(),
  radiusM: z.number().optional(),
  polygon: z.array(coord).optional(),
  neighbourhood: z.string().optional(),
});
export type Area = z.infer<typeof areaSchema>;

/** Creation mode: a sequenced escape-game vs an unordered, cited place collection. */
export const CREATION_MODES = ["game", "guide"] as const;
export const creationModeSchema = z.enum(CREATION_MODES);
export type CreationMode = z.infer<typeof creationModeSchema>;

export const briefSchema = z.object({
  mode: creationModeSchema.default("game"),
  city: z.string(),
  area: areaSchema,
  theme: z.string(),
  audience: z.enum(["family", "adults", "tourists", "locals"]),
  difficulty: z.number().int().min(1).max(5).default(3),
  targetSteps: z.number().int().positive().default(6),
  targetDurationMin: z.number().int().positive().default(90),
  languages: z.array(z.enum(["ro", "en"])).default(["ro", "en"]),
  tone: z.string().optional(),
  brandVoice: z.string().optional(),
  mustInclude: z.array(z.string()).optional(),
  avoid: z.array(z.string()).optional(),
  startPoint: coord.optional(),
  startPointName: z.string().optional(),
  endPoint: coord.optional(),
  title: z.string().optional(),
  seedNotes: z.string().optional(),
});
export type Brief = z.infer<typeof briefSchema>;

export const sourceSchema = z.object({
  kind: z.enum(["wikipedia", "wikidata", "osm", "archive", "web"]),
  ref: z.string(),
  retrievedAt: z.string().optional(),
});
export const evidenceSchema = z.object({
  kind: z.enum(["image", "source", "onsite"]),
  ref: z.string(),
  note: z.string().optional(),
});
export const factSchema = z.object({
  text: z.string(),
  source: sourceSchema,
  confidence: z.number().min(0).max(1).optional(),
  verification: verifyStatusSchema.default("unverified"),
});
export const featureSchema = z.object({
  id: z.string(),
  description: z.string(),
  verification: verifyStatusSchema.default("unverified"),
  evidence: z.array(evidenceSchema).default([]),
});

export const placeDossierSchema = z.object({
  id: z.string(),
  name: z.string(),
  coords: coord,
  refs: z.object({ osmId: z.string().optional(), wikidataId: z.string().optional(), placeId: z.string().optional() }).optional(),
  category: z.string().optional(),
  features: z.array(featureSchema).default([]),
  facts: z.array(factSchema).default([]),
  imagery: z.array(z.object({ provider: z.enum(["streetview", "mapillary", "wikipedia"]), url: z.string(), heading: z.number().optional() })).default([]),
  storyPotential: z.number().min(0).max(1).optional(),
  verification: verifyStatusSchema.default("unverified"),
  selected: z.boolean().default(false),
});
export type PlaceDossier = z.infer<typeof placeDossierSchema>;

export const chatMessageSchema = z.object({
  role: z.enum(["creator", "codirector"]),
  text: z.string(),
  at: z.string(),
});
export type ChatMessage = z.infer<typeof chatMessageSchema>;

/** Narrative slice (Build · Story): a cohesive story drafted over the route, one
 *  beat per place (keyed by placeId). Written by the Narrative Designer agent. */
export const narrativeBeatSchema = z.object({
  placeId: z.string(),
  beat: z.string(),
  reveal: z.string().optional(),
});
export const narrativeSchema = z.object({
  title: z.string(),
  logline: z.string(),
  synopsis: z.string(),
  beats: z.array(narrativeBeatSchema).default([]),
  themeTags: z.array(z.string()).default([]),
  generatedAt: z.string().optional(),
});
export type Narrative = z.infer<typeof narrativeSchema>;

/** Steps slice (Build · Steps): one location puzzle per stop, with the Playtester's
 *  verdict. Written by the Puzzle Designer ↔ Playtester critic loop. */
export const stepPlaytestSchema = z.object({
  solvable: z.boolean(),
  ambiguity: z.number(),
  difficulty: z.number(),
  iterations: z.number().int(),
  notes: z.array(z.string()).default([]),
});
export const gameStepSchema = z.object({
  id: z.string(),
  placeId: z.string(),
  clue: z.string(),
  answer: z.string(),
  acceptedAnswers: z.array(z.string()).default([]),
  hints: z.array(z.string()).default([]),
  difficulty: z.number().optional(),
  playtest: stepPlaytestSchema.optional(),
});
export type GameStep = z.infer<typeof gameStepSchema>;

/** QA slice (Ship · QA): the readiness gate over the whole game. Deterministic
 *  checks + an LLM safety/coherence review. Blocking issues stop submission. */
export const qaCheckSchema = z.object({
  key: z.string(),
  label: z.string(),
  status: z.enum(["pass", "warn", "fail"]),
  detail: z.string().optional(),
});
export const qaReportSchema = z.object({
  checks: z.array(qaCheckSchema).default([]),
  blockingIssues: z.array(z.string()).default([]),
  readiness: z.number(),
  ready: z.boolean(),
  generatedAt: z.string().optional(),
});
export type QaReport = z.infer<typeof qaReportSchema>;

export const budgetSchema = z.object({
  tokens: z.number().default(0),
  usd: z.number().default(0),
  durationMs: z.number().default(0),
  ceilingUsd: z.number().default(5),
});

/** Top-level working doc. Later-stage slices (route, narrative, steps, …) are
 *  added as their phases are built; kept loose here so they can extend without
 *  a schema migration of the jsonb. */
export const gameSpecSchema = z.object({
  id: z.string(),
  version: z.number().int().default(1),
  status: gameStageSchema.default("draft"),
  createdBy: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  brief: briefSchema.optional(),
  places: z.array(placeDossierSchema).default([]),
  narrative: narrativeSchema.optional(),
  steps: z.array(gameStepSchema).optional(),
  qa: qaReportSchema.optional(),
  /** Keys of every POI ever surfaced by the Scout, so "find more" never repeats one. */
  seenPlaces: z.array(z.string()).default([]),
  chat: z.array(chatMessageSchema).default([]),
  budget: budgetSchema.default({ tokens: 0, usd: 0, durationMs: 0, ceilingUsd: 5 }),
}).catchall(z.unknown());
export type GameSpec = z.infer<typeof gameSpecSchema>;
