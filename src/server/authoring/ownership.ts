import { eq } from "drizzle-orm";
import { db } from "@/server/db/client";
import { games, gameVersions } from "@/server/db/schema";
import { ForbiddenError } from "@/server/auth/roles";
import { NotFoundError, ConflictError } from "./errors";

export type DbOrTx = Pick<typeof db, "select" | "insert" | "update" | "delete" | "transaction">;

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
