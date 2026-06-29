import "server-only";
import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { games, agentRuns, checkpoints } from "@/server/db/schema";
import { gameSpecSchema, type GameSpec, type GameStage, type Brief } from "@/server/ai/spec";
import { assertOwnsGame, type DbOrTx } from "./ownership";
import { NotFoundError } from "./errors";

/** Reads + validates the working GameSpec for a creator-owned game. */
export async function readSpec(gameId: string, creatorClerkId: string): Promise<GameSpec | null> {
  await assertOwnsGame(gameId, creatorClerkId);
  const [row] = await db.select({ spec: games.spec }).from(games).where(eq(games.id, gameId));
  if (!row) throw new NotFoundError("game", gameId);
  if (!row.spec) return null;
  return gameSpecSchema.parse(row.spec);
}

/** Pipeline-internal: read the raw spec by id (no creator scoping; runs server-side). */
export async function readSpecUnsafe(gameId: string, tx: DbOrTx = db): Promise<GameSpec | null> {
  const [row] = await tx.select({ spec: games.spec }).from(games).where(eq(games.id, gameId));
  if (!row) throw new NotFoundError("game", gameId);
  return row.spec ? gameSpecSchema.parse(row.spec) : null;
}

/** Initialize the spec from a normalized brief (Intake output) and advance to scouting. */
export async function initSpec(
  gameId: string,
  creatorClerkId: string,
  brief: Brief,
  nowIso: string,
): Promise<GameSpec> {
  await assertOwnsGame(gameId, creatorClerkId);
  const spec: GameSpec = gameSpecSchema.parse({
    id: gameId,
    version: 1,
    status: "scouting",
    createdBy: creatorClerkId,
    createdAt: nowIso,
    updatedAt: nowIso,
    brief,
    places: [],
    budget: { tokens: 0, usd: 0, durationMs: 0, ceilingUsd: brief.seedNotes ? 5 : 5 },
  });
  await db.update(games)
    .set({ spec, status: "scouting", currentStage: "places", updatedAt: new Date() })
    .where(eq(games.id, gameId));
  return spec;
}

/** Merge a partial slice into the spec jsonb (pipeline-internal). Returns the merged spec. */
export async function writeSpecSlice(gameId: string, patch: Partial<GameSpec>, tx: DbOrTx = db): Promise<GameSpec> {
  const current = await readSpecUnsafe(gameId, tx);
  if (!current) throw new NotFoundError("game_spec", gameId);
  const merged = gameSpecSchema.parse({ ...current, ...patch, updatedAt: new Date().toISOString() });
  await tx.update(games).set({ spec: merged, updatedAt: new Date() }).where(eq(games.id, gameId));
  return merged;
}

/** Advance the game's coarse status + sub-stage pointer (the resume signal). */
export async function setStage(gameId: string, status: GameStage, currentStage: string | null, tx: DbOrTx = db): Promise<void> {
  await tx.update(games).set({ status, currentStage, updatedAt: new Date() }).where(eq(games.id, gameId));
}

/** Provenance: record an agent invocation's model + token + cost. */
export async function appendAgentRun(entry: {
  gameId: string;
  agent: string;
  model?: string;
  tokensIn?: number;
  tokensOut?: number;
  usd?: number;
  wrote?: string;
}, tx: DbOrTx = db): Promise<void> {
  await tx.insert(agentRuns).values(entry);
}

/** HITL audit: record a gate decision (approve/edit/reject/auto/changes). */
export async function appendCheckpoint(entry: {
  gameId: string;
  gate: string;
  actor: string;
  action: "approved" | "edited" | "rejected" | "auto_approved" | "changes_requested";
  feedback?: string;
}, tx: DbOrTx = db): Promise<void> {
  await tx.insert(checkpoints).values(entry);
}
