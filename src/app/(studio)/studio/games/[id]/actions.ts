"use server";

import { generateText } from "ai";
import { getCurrentUser } from "@/server/auth/roles";
import { model } from "@/server/ai/client";
import { readSpec, writeSpecSlice, appendAgentRun, appendCheckpoint, setStage } from "@/server/authoring/spec";
import { approveCandidatePlaces, mirrorCandidatePlaces } from "@/server/authoring/places";
import { runLocationScout } from "@/server/ai/agents/location-scout";
import { runChronicler } from "@/server/ai/agents/chronicler";
import { runNarrativeDesigner } from "@/server/ai/agents/narrative-designer";
import { runStepsmith } from "@/server/ai/agents/stepsmith";
import { runQaGate } from "@/server/ai/agents/qa-gate";
import { fetchPoisInBbox } from "@/server/ai/connectors/overpass";
import { deleteGameForCreator } from "@/server/authoring/delete-game";
import { assertOwnsGame } from "@/server/authoring/ownership";
import { inngest } from "@/server/orchestration/client";
import type { ChatMessage, GameStep, Narrative, PlaceDossier, QaReport } from "@/server/ai/spec";

export interface UiFact {
  text: string;
  sourceUrl?: string;
}
export interface UiPlace {
  id: string;
  name: string;
  coords: [number, number];
  storyPotential?: number;
  category?: string;
  osmId?: string;
  wikidataId?: string;
  selected: boolean;
  verification?: string;
  researched?: boolean;
  facts?: UiFact[];
  imageUrl?: string;
}
export type PlacesResult = { ok: true; places: UiPlace[]; newId?: string; addedCount?: number } | { ok: false; error: string };
export type GateResult = { ok: true } | { ok: false; error: string };

/** A real OSM landmark in the current viewport, not yet part of the game. */
export interface Landmark {
  name: string;
  coords: [number, number];
  category?: string;
  osmId?: string;
  wikidataId?: string;
}
export type LandmarksResult = { ok: true; landmarks: Landmark[] } | { ok: false; error: string };

function uiPlaces(spec: Awaited<ReturnType<typeof readSpec>>): UiPlace[] {
  return (spec?.places ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    coords: p.coords,
    storyPotential: p.storyPotential,
    category: p.category,
    osmId: p.refs?.osmId,
    wikidataId: p.refs?.wikidataId,
    selected: !!p.selected,
    verification: p.verification,
    researched: (p.facts?.length ?? 0) > 0,
    facts: (p.facts ?? []).map((f) => ({ text: f.text, sourceUrl: f.source?.ref })),
    imageUrl: p.imagery?.find((i) => i.url)?.url,
  }));
}

/** Toggle a place's chosen state (persisted in the spec; resumable). */
export async function togglePlaceSelected(gameId: string, placeId: string): Promise<PlacesResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec) return { ok: false, error: "No brief yet" };
    const places = (spec.places ?? []).map((p) => (p.id === placeId ? { ...p, selected: !p.selected } : p));
    const updated = await writeSpecSlice(gameId, { places });
    return { ok: true, places: uiPlaces(updated) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed" };
  }
}

/** Find more places — keep the chosen ones, refresh the rest with new finds. */
export async function findMorePlaces(gameId: string): Promise<PlacesResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    const before = await readSpec(gameId, user.clerkId);
    const beforeIds = new Set((before?.places ?? []).map((p) => p.id));
    await runLocationScout(gameId, { keepSelected: true });
    const spec = await readSpec(gameId, user.clerkId);
    const places = uiPlaces(spec);
    const addedCount = places.filter((p) => !beforeIds.has(p.id)).length;
    return { ok: true, places, addedCount };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Find more failed" };
  }
}

/** Drop a manual place at a map location the creator chose. Added selected, name editable. */
export async function addManualPlace(gameId: string, coords: [number, number]): Promise<PlacesResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec) return { ok: false, error: "No brief yet" };
    const dossier: PlaceDossier = {
      id: crypto.randomUUID(),
      name: "New place",
      coords,
      features: [],
      facts: [],
      imagery: [],
      verification: "unverified",
      selected: true,
    };
    const places = [...(spec.places ?? []), dossier];
    const updated = await writeSpecSlice(gameId, { places });
    await mirrorCandidatePlaces(gameId, places);
    return { ok: true, places: uiPlaces(updated), newId: dossier.id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to add place" };
  }
}

/** Reposition a place to new coords (drag-and-drop on the map). */
export async function movePlace(gameId: string, placeId: string, coords: [number, number]): Promise<PlacesResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec) return { ok: false, error: "No brief yet" };
    const places = (spec.places ?? []).map((p) => (p.id === placeId ? { ...p, coords } : p));
    const updated = await writeSpecSlice(gameId, { places });
    await mirrorCandidatePlaces(gameId, places);
    return { ok: true, places: uiPlaces(updated) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Move failed" };
  }
}

/** Remove a place entirely from the game. */
export async function removePlace(gameId: string, placeId: string): Promise<PlacesResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec) return { ok: false, error: "No brief yet" };
    const places = (spec.places ?? []).filter((p) => p.id !== placeId);
    const updated = await writeSpecSlice(gameId, { places });
    await mirrorCandidatePlaces(gameId, places);
    return { ok: true, places: uiPlaces(updated) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Delete failed" };
  }
}

/** Persist a new top-to-bottom order for the places (the route sequence). */
export async function reorderPlaces(gameId: string, orderedIds: string[]): Promise<PlacesResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec) return { ok: false, error: "No brief yet" };
    const byId = new Map((spec.places ?? []).map((p) => [p.id, p]));
    const ordered = orderedIds.map((id) => byId.get(id)).filter((p): p is PlaceDossier => !!p);
    // Keep any places not present in orderedIds (safety) at the end, original order.
    const seen = new Set(orderedIds);
    const rest = (spec.places ?? []).filter((p) => !seen.has(p.id));
    const places = [...ordered, ...rest];
    const updated = await writeSpecSlice(gameId, { places });
    await mirrorCandidatePlaces(gameId, places);
    return { ok: true, places: uiPlaces(updated) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Reorder failed" };
  }
}

export interface UiStartPoint {
  coords: [number, number];
  name: string;
}
export type StartPointResult = { ok: true; startPoint: UiStartPoint | null } | { ok: false; error: string };

/** Set / move / rename the game's starting point (stored on the brief, not a step). */
export async function updateStartPoint(
  gameId: string,
  patch: { coords?: [number, number]; name?: string },
): Promise<StartPointResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec?.brief) return { ok: false, error: "No brief yet" };
    const startPoint = patch.coords ?? spec.brief.startPoint;
    if (!startPoint) return { ok: false, error: "No start point to update" };
    const startPointName =
      patch.name !== undefined ? patch.name.trim() || "Start" : spec.brief.startPointName ?? "Start";
    const brief = { ...spec.brief, startPoint, startPointName };
    await writeSpecSlice(gameId, { brief });
    return { ok: true, startPoint: { coords: startPoint, name: startPointName } };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to set start point" };
  }
}

/** Rename a place (used for manually-dropped pins). */
export async function renamePlace(gameId: string, placeId: string, name: string): Promise<PlacesResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec) return { ok: false, error: "No brief yet" };
    const trimmed = name.trim() || "Untitled place";
    const places = (spec.places ?? []).map((p) => (p.id === placeId ? { ...p, name: trimmed } : p));
    const updated = await writeSpecSlice(gameId, { places });
    await mirrorCandidatePlaces(gameId, places);
    return { ok: true, places: uiPlaces(updated) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Rename failed" };
  }
}

/** Permanently delete a game (and all its creation data) at any stage. Human-only. */
export async function deleteGame(gameId: string): Promise<GateResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await deleteGameForCreator(gameId, user.clerkId);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Delete failed" };
  }
}

/** Research the unverified places (Chronicler, incremental). Re-runnable; never re-does
 *  already-researched places, and does NOT advance the game's status. */
export async function researchPlaces(gameId: string, placeIds?: string[]): Promise<PlacesResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    await runChronicler(gameId, { advance: false, onlyIds: placeIds });
    const spec = await readSpec(gameId, user.clerkId);
    return { ok: true, places: uiPlaces(spec) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Research failed" };
  }
}

/** Build-phase inputs collected just-in-time when the creator enters the Build phase.
 *  These feed agents not yet wired (Route Planner, Puzzle Designer/Playtester, Narrative
 *  Designer); we persist them into the brief now so they're ready when those stages run. */
export interface UpdateBriefInput {
  targetDurationMin?: number;
  difficulty?: number;
  tone?: string;
  brandVoice?: string;
}

/** Patch the deferred Build-phase fields onto the existing brief (shallow merge). Human-only. */
export async function updateBrief(gameId: string, patch: UpdateBriefInput): Promise<GateResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec?.brief) return { ok: false, error: "No brief yet" };
    const brief = {
      ...spec.brief,
      ...(patch.targetDurationMin != null ? { targetDurationMin: patch.targetDurationMin } : {}),
      ...(patch.difficulty != null ? { difficulty: patch.difficulty } : {}),
      tone: patch.tone?.trim() || spec.brief.tone,
      brandVoice: patch.brandVoice?.trim() || spec.brief.brandVoice,
    };
    await writeSpecSlice(gameId, { brief });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to save" };
  }
}

export type NarrativeResult = { ok: true; narrative: Narrative } | { ok: false; error: string };

/** Draft (or regenerate) the game's story over the chosen route. Runs the Narrative
 *  Designer agent and advances the game to `story_review`. Human-triggered. */
export async function draftNarrative(gameId: string): Promise<NarrativeResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    await runNarrativeDesigner(gameId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec?.narrative) return { ok: false, error: "No narrative produced" };
    return { ok: true, narrative: spec.narrative };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Story draft failed" };
  }
}

export type StepsResult = { ok: true; steps: GameStep[] } | { ok: false; error: string };

/** Generate (or regenerate) the per-stop puzzles via the Puzzle Designer ↔ Playtester
 *  critic loop. Advances the game to `steps_review`. Human-triggered; can be slow. */
export async function generateSteps(gameId: string): Promise<StepsResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    await runStepsmith(gameId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec?.steps?.length) return { ok: false, error: "No steps produced" };
    return { ok: true, steps: spec.steps };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Step generation failed" };
  }
}

export type QaResult = { ok: true; qa: QaReport } | { ok: false; error: string };

/** Run the QA / readiness gate over the whole game. Advances to `ready` only when
 *  there are no blocking issues. Human-triggered. */
export async function runQa(gameId: string): Promise<QaResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    await runQaGate(gameId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec?.qa) return { ok: false, error: "No QA report produced" };
    return { ok: true, qa: spec.qa };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "QA failed" };
  }
}

/** Submit a ready game to admin review. Gated on QA readiness. Human-only. */
export async function submitForReview(gameId: string): Promise<GateResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec?.qa?.ready) return { ok: false, error: "Pass the readiness check before submitting." };
    await setStage(gameId, "in_review", "submit");
    await appendCheckpoint({ gameId, gate: "qa", actor: user.clerkId, action: "approved" });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Submit failed" };
  }
}

/** Real OSM landmarks inside the current map viewport, minus ones already in the game. */
export async function fetchLandmarks(
  gameId: string,
  bbox: { south: number; west: number; north: number; east: number },
): Promise<LandmarksResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec) return { ok: false, error: "No brief yet" };
    const pois = await fetchPoisInBbox(bbox);
    // Hide POIs already represented (by OSM id or by name) so the overlay only shows what's addable.
    const haveOsm = new Set((spec.places ?? []).map((p) => p.refs?.osmId).filter(Boolean));
    const haveName = new Set((spec.places ?? []).map((p) => p.name.toLowerCase()));
    const landmarks: Landmark[] = pois
      .filter((p) => !(p.osmId && haveOsm.has(p.osmId)) && !haveName.has(p.name.toLowerCase()))
      .map((p) => ({ name: p.name, coords: [p.lat, p.lng], category: p.category, osmId: p.osmId, wikidataId: p.wikidataId }));
    return { ok: true, landmarks };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to load landmarks" };
  }
}

/** Promote a real OSM landmark into the game as a chosen place (truth-first: real refs only). */
export async function addLandmarkPlace(gameId: string, landmark: Landmark): Promise<PlacesResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    const spec = await readSpec(gameId, user.clerkId);
    if (!spec) return { ok: false, error: "No brief yet" };
    const existing = spec.places ?? [];
    if (existing.some((p) => p.name.toLowerCase() === landmark.name.toLowerCase())) {
      return { ok: true, places: uiPlaces(spec) };
    }
    const dossier: PlaceDossier = {
      id: crypto.randomUUID(),
      name: landmark.name,
      coords: landmark.coords,
      refs: { osmId: landmark.osmId, wikidataId: landmark.wikidataId },
      category: landmark.category,
      features: [],
      facts: [],
      imagery: [],
      verification: "data_verified",
      selected: true,
    };
    const places = [...existing, dossier];
    const updated = await writeSpecSlice(gameId, { places });
    await mirrorCandidatePlaces(gameId, places);
    return { ok: true, places: uiPlaces(updated) };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Failed to add place" };
  }
}

/**
 * Places gate (APPROVE): keep ONLY the selected places, advance to `researching`,
 * and emit the resolve event that resumes the paused pipeline. Human-only.
 */
export async function approvePlaces(gameId: string): Promise<GateResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    await assertOwnsGame(gameId, user.clerkId);
    const spec = await readSpec(gameId, user.clerkId);
    const selected = (spec?.places ?? []).filter((p) => p.selected);
    if (selected.length === 0) return { ok: false, error: "Select at least one place to approve." };
    await writeSpecSlice(gameId, { places: selected, status: "researching" });
    await mirrorCandidatePlaces(gameId, selected);
    await approveCandidatePlaces(gameId);
    await appendCheckpoint({ gameId, gate: "places", actor: user.clerkId, action: "approved" });
    await setStage(gameId, "researching", "research");
    try {
      await inngest.send({ name: "veil/game.checkpoint.resolved", data: { specId: gameId, gate: "places" } });
    } catch {
      // Worker offline in dev; status is advanced and resumable.
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Approve failed" };
  }
}

export type CoDirectorResult =
  | { ok: true; messages: ChatMessage[] }
  | { ok: false; error: string };

const CO_DIRECTOR_SYSTEM = `You are the Veil Co-director: a concise, practical assistant that helps a
creator steer the AI building their city game. Veil games are grounded in REAL places, history, and
images — never invent facts or places. Acknowledge the creator's steering, reflect how it affects the
current stage, and suggest the next concrete move. Keep replies to 1-3 sentences. Do not output JSON.`;

function briefSummary(spec: Awaited<ReturnType<typeof readSpec>>): string {
  if (!spec?.brief) return "No brief yet.";
  const b = spec.brief;
  const places = spec.places?.length ? ` ${spec.places.length} candidate places.` : "";
  return `City: ${b.city}. Theme: ${b.theme}. Audience: ${b.audience}. ~${b.targetSteps} steps, ${b.targetDurationMin} min. Status: ${spec.status}.${places}`;
}

/** Appends the creator's message + a grounded co-director reply to spec.chat. */
export async function sendCoDirectorMessage(gameId: string, text: string): Promise<CoDirectorResult> {
  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, error: "Not signed in" };
    const trimmed = text.trim();
    if (!trimmed) return { ok: false, error: "Empty message" };

    const spec = await readSpec(gameId, user.clerkId);
    if (!spec) return { ok: false, error: "Submit the brief first to start a conversation." };

    const history = spec.chat ?? [];
    const nowIso = new Date().toISOString();
    const creatorMsg: ChatMessage = { role: "creator", text: trimmed, at: nowIso };

    const recent = history.slice(-6).map((m) => `${m.role === "creator" ? "Creator" : "Co-director"}: ${m.text}`).join("\n");
    const result = await generateText({
      model: model("haiku"),
      system: CO_DIRECTOR_SYSTEM,
      prompt: `Game so far — ${briefSummary(spec)}\n\nRecent conversation:\n${recent}\n\nCreator: ${trimmed}\n\nCo-director:`,
      temperature: 0.4,
    });

    const reply: ChatMessage = { role: "codirector", text: result.text.trim(), at: new Date().toISOString() };
    const messages = [...history, creatorMsg, reply];
    await writeSpecSlice(gameId, { chat: messages });
    await appendAgentRun({
      gameId,
      agent: "co-director",
      model: "claude-haiku-4-5-20251001",
      tokensIn: result.usage?.inputTokens ?? 0,
      tokensOut: result.usage?.outputTokens ?? 0,
      wrote: "chat",
    });
    return { ok: true, messages };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Co-director failed" };
  }
}
