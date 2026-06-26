import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { generateStructured } from "@/server/ai/client";
import { fetchPois, type RawPoi } from "@/server/ai/connectors/overpass";
import { BUCHAREST_STUB_POIS } from "@/server/ai/connectors/stub-pois";
import { readSpecUnsafe, writeSpecSlice, setStage, appendAgentRun } from "@/server/authoring/spec";
import { mirrorCandidatePlaces } from "@/server/authoring/places";
import type { PlaceDossier } from "@/server/ai/spec";

const scoutSchema = z.object({
  selections: z.array(
    z.object({
      index: z.number().int(),
      storyPotential: z.number().min(0).max(1),
      reason: z.string(),
    }),
  ),
});

const SCOUT_SYSTEM = `You are the Veil Location Scout. You are given a numbered list of REAL points of interest
(retrieved from OpenStreetMap). Select the ones with the strongest story potential for the game's theme and
audience, and score each from 0 to 1. CRITICAL: you may ONLY reference items by their given index — never
invent a place, name, or coordinate. Prefer a walkable, varied set. Return the best candidates (about twice
the target step count) ordered by story potential.`;

/**
 * S1 Location Scout (grounding): fetch real POIs near the brief's area, let the
 * model score/select (never invent — coords + refs come from the connector),
 * write candidate place dossiers to the spec + the places table, and advance to
 * `places_review`. Idempotent: safe to retry (candidates are replaced).
 */
export async function runLocationScout(gameId: string, opts: { keepSelected?: boolean } = {}): Promise<void> {
  const spec = await readSpecUnsafe(gameId);
  if (!spec?.brief) throw new Error("Scout: brief missing");
  const brief = spec.brief;

  // "Find more" keeps the creator's chosen places and only refreshes the rest.
  const kept = opts.keepSelected ? (spec.places ?? []).filter((p) => p.selected) : [];

  // Stable key per POI (prefer the OSM id; fall back to the name).
  const keyOf = (name: string, osmId?: string) => (osmId ? `osm:${osmId}` : `name:${name.toLowerCase()}`);

  // Exclude anything ALREADY in the list (selected or not) AND anything ever shown
  // before — so "find more" only surfaces genuinely new places, this round or later.
  const exclude = new Set<string>(spec.seenPlaces ?? []);
  for (const p of spec.places ?? []) exclude.add(keyOf(p.name, p.refs?.osmId));

  // Real POIs (live), with offline fallback so creation never blocks.
  let pois: RawPoi[] = await fetchPois({
    city: brief.city,
    neighbourhood: brief.area.neighbourhood,
    radiusM: brief.area.radiusM,
  });
  if (pois.length === 0) pois = BUCHAREST_STUB_POIS;
  pois = pois.filter((p) => !exclude.has(keyOf(p.name, p.osmId)));

  const needNew = Math.max(brief.targetSteps * 2 - kept.length, 4);
  const list = pois.map((p, i) => `${i}. ${p.name}${p.category ? ` (${p.category})` : ""}`).join("\n");

  const { object, usage, modelId } = await generateStructured({
    tier: "sonnet",
    schema: scoutSchema,
    system: SCOUT_SYSTEM,
    prompt: `Theme: ${brief.theme}. Audience: ${brief.audience}. Target steps: ${brief.targetSteps} (pick ~${needNew}).
${brief.mustInclude?.length ? `Must-include if present: ${brief.mustInclude.join(", ")}.` : ""}
${brief.avoid?.length ? `Avoid: ${brief.avoid.join(", ")}.` : ""}

Real POIs:
${list}`,
  });

  // Map selections back to the REAL poi data (grounding: model only picked indices).
  const newDossiers: PlaceDossier[] = object.selections
    .filter((s) => s.index >= 0 && s.index < pois.length)
    .sort((a, b) => b.storyPotential - a.storyPotential)
    .slice(0, needNew)
    .map((s) => {
      const poi = pois[s.index];
      const refs = poi.osmId || poi.wikidataId ? { osmId: poi.osmId, wikidataId: poi.wikidataId } : undefined;
      return {
        id: randomUUID(),
        name: poi.name,
        coords: [poi.lat, poi.lng] as [number, number],
        refs,
        category: poi.category,
        features: [],
        facts: [],
        imagery: [],
        storyPotential: s.storyPotential,
        verification: "data_verified" as const,
        selected: false,
      };
    });

  const dossiers = [...kept, ...newDossiers];
  // Remember everything surfaced so far (kept + new) so it never reappears on "find more".
  const seenPlaces = [...exclude];
  for (const d of dossiers) seenPlaces.push(keyOf(d.name, d.refs?.osmId));
  await writeSpecSlice(gameId, { places: dossiers, status: "places_review", seenPlaces: [...new Set(seenPlaces)] });
  await mirrorCandidatePlaces(gameId, dossiers);
  await setStage(gameId, "places_review", "places");
  await appendAgentRun({
    gameId,
    agent: "location-scout",
    model: modelId,
    tokensIn: usage.inputTokens,
    tokensOut: usage.outputTokens,
    wrote: "places",
  });
}
