"use server";

import { getCurrentUser } from "@/server/auth/roles";
import { updateStep, type UpdateStepPatch } from "@/server/authoring/steps";
import { createMediaUpload, confirmMediaUpload } from "@/server/media/media";
import { setGameCover } from "@/server/authoring/cover";
import { assertOwnsGame } from "@/server/authoring/ownership";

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
