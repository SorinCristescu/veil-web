"use server";

import { getCurrentUser } from "@/server/auth/roles";
import { updateStep, type UpdateStepPatch } from "@/server/authoring/steps";
import { createMediaUpload, confirmMediaUpload } from "@/server/media/media";
import { setGameCover } from "@/server/authoring/cover";
import { assertOwnsGame } from "@/server/authoring/ownership";
import { createGame } from "@/server/authoring/games";
import { initSpec } from "@/server/authoring/spec";
import { runIntake, type RawBriefInput } from "@/server/ai/agents/intake";
import { inngest } from "@/server/orchestration/client";

export type CreateGameResult = { ok: true; gameId: string } | { ok: false; error: string };

/**
 * S0 Brief (START): creates the game, runs Intake to normalize the brief into
 * spec.brief, advances to `scouting`, and fires the pipeline event. The Inngest
 * send is best-effort so creation succeeds even if the dev worker isn't running.
 */
export async function createGameFromBrief(
  input: RawBriefInput & { cityId: string },
): Promise<CreateGameResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    if (!input.cityId) return { ok: false, error: "Pick a city" };
    if (!input.theme.trim()) return { ok: false, error: "Theme is required" };

    const { gameId } = await createGame({
      creatorClerkId: user.clerkId,
      cityId: input.cityId,
      title: input.title?.trim() || "Untitled game",
      languageTags: input.languages,
    });

    const brief = await runIntake(input);
    await initSpec(gameId, user.clerkId, brief, new Date().toISOString());

    try {
      await inngest.send({ name: "veil/game.run.requested", data: { specId: gameId } });
    } catch {
      // Pipeline worker may be offline in dev; the game is created and resumable.
    }

    return { ok: true, gameId };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to create game" };
  }
}

export type SaveStepResult = { ok: true } | { ok: false; error: string };

/**
 * Persists step edits from the step editor. Ownership + draft-state are enforced
 * inside updateStep via the existing authoring guards. Returns a result object so
 * the client can surface a toast rather than throwing across the boundary.
 */
export async function saveStepAction(stepId: string, patch: UpdateStepPatch): Promise<SaveStepResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await updateStep(stepId, user.clerkId, patch);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to save step" };
  }
}

const COVER_TYPES = ["image/jpeg", "image/png", "image/webp"];

export type RequestCoverResult =
  | { ok: true; assetId: string; uploadUrl: string }
  | { ok: false; error: string };

export async function requestCoverUpload(
  gameId: string,
  input: { contentType: string; altText: string },
): Promise<RequestCoverResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    if (!COVER_TYPES.includes(input.contentType)) return { ok: false, error: "Use a JPEG, PNG, or WebP image" };
    if (!input.altText.trim()) return { ok: false, error: "Alt text is required" };
    await assertOwnsGame(gameId, user.clerkId);
    const { assetId, uploadUrl } = await createMediaUpload({
      ownerClerkId: user.clerkId,
      kind: "image",
      contentType: input.contentType,
      altText: input.altText,
    });
    return { ok: true, assetId, uploadUrl };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to start upload" };
  }
}

export type ConfirmCoverResult = { ok: true } | { ok: false; error: string };

export async function confirmCoverUpload(input: {
  gameId: string;
  assetId: string;
  sizeBytes?: number;
}): Promise<ConfirmCoverResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await confirmMediaUpload(input.assetId, user.clerkId, { sizeBytes: input.sizeBytes });
    await setGameCover(input.gameId, input.assetId, user.clerkId);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to save cover" };
  }
}
