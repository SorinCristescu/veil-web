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
