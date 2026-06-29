import "server-only";
import { z } from "zod";
import { generateStructured } from "@/server/ai/client";
import { fetchPlaceFacts } from "@/server/ai/connectors/wikipedia";
import { readSpecUnsafe, writeSpecSlice, setStage, appendAgentRun } from "@/server/authoring/spec";
import { getKnowledge, putKnowledge, keyForRefs } from "@/server/authoring/place-knowledge";
import type { PlaceDossier } from "@/server/ai/spec";

const distillSchema = z.object({
  facts: z.array(z.object({ text: z.string(), confidence: z.number().min(0).max(1).optional() })).max(4),
});

const CHRONICLER_SYSTEM = `You are the Veil Chronicler. You are given an encyclopedic extract about a REAL place.
Write 2-4 concise, vivid, TRUE facts a city game or guide could use. CRITICAL: every fact must be directly
supported by the extract — never add anything not present in it. Prefer concrete, surprising, sensory or
historical details over generic description. No marketing fluff.`;

/** A place is "researched" once it carries at least one cited fact. */
export function isResearched(p: PlaceDossier): boolean {
  return (p.facts?.length ?? 0) > 0;
}

/**
 * S2 Chronicler (grounding): enrich the place pool with cited facts from Wikipedia.
 * INCREMENTAL + IDEMPOTENT — only touches places that aren't researched yet, so it
 * is safe to re-run after the creator adds more places (game or guide mode). On
 * completion advances the mode tail: a game → `routing` (Build), a guide → `ready`.
 */
export async function runChronicler(
  gameId: string,
  opts: { advance?: boolean; onlyIds?: string[] } = {},
): Promise<void> {
  const spec = await readSpecUnsafe(gameId);
  if (!spec) throw new Error("Chronicler: spec missing");
  const city = spec.brief?.city ?? "";
  const places = spec.places ?? [];

  let tokensIn = 0;
  let tokensOut = 0;
  let modelId = "";
  let reused = 0;
  const nowIso = new Date().toISOString();

  // Target = unresearched places, optionally narrowed to a chosen subset.
  const onlyIds = opts.onlyIds ? new Set(opts.onlyIds) : null;
  const isTarget = (p: PlaceDossier) => !isResearched(p) && (!onlyIds || onlyIds.has(p.id));

  // Shared knowledge base: reuse dossiers already researched for these real places
  // in ANY game/guide — so we never re-research (and re-pay for) the same place.
  const targetKeys = places
    .filter(isTarget)
    .map((p) => keyForRefs(p.refs))
    .filter((k): k is string => !!k);
  const cache = await getKnowledge(targetKeys);

  // Research one place: cache → fetch → LLM → cache write. NEVER throws — returns
  // the enriched place (or the original untouched on miss/failure).
  async function researchOne(p: PlaceDossier): Promise<{
    place: PlaceDossier;
    tokensIn: number;
    tokensOut: number;
    modelId: string;
    reused: boolean;
  }> {
    const key = keyForRefs(p.refs);

    // 1) Cache hit — reuse the shared dossier, zero LLM/API cost.
    const known = key ? cache.get(key) : undefined;
    if (known && (known.facts?.length ?? 0) > 0) {
      return {
        place: {
          ...p,
          facts: known.facts,
          features: known.features?.length ? known.features : p.features,
          imagery: known.imagery?.length ? known.imagery : p.imagery,
          verification: "data_verified",
        },
        tokensIn: 0,
        tokensOut: 0,
        modelId: "",
        reused: true,
      };
    }

    // 2) Miss — research it, then best-effort write the dossier back to the KB.
    try {
      const found = await fetchPlaceFacts({ name: p.name, city });
      if (!found?.extract) return { place: p, tokensIn: 0, tokensOut: 0, modelId: "", reused: false };
      const { object, usage, modelId: mid } = await generateStructured({
        tier: "haiku",
        schema: distillSchema,
        system: CHRONICLER_SYSTEM,
        prompt: `Place: ${p.name}${found.description ? ` — ${found.description}` : ""}\n\nExtract:\n${found.extract}`,
      });
      const source = { kind: "wikipedia" as const, ref: found.sourceUrl, retrievedAt: nowIso };
      const facts = object.facts.map((f) => ({
        text: f.text,
        source,
        confidence: f.confidence,
        verification: "data_verified" as const,
      }));
      const imagery = found.imageUrl ? [{ provider: "wikipedia" as const, url: found.imageUrl }] : p.imagery ?? [];
      if (key) {
        try {
          await putKnowledge({
            key,
            osmId: p.refs?.osmId,
            wikidataId: p.refs?.wikidataId,
            name: p.name,
            lat: p.coords[0],
            lng: p.coords[1],
            dossier: { facts, features: p.features, imagery },
            source: "wikipedia",
          });
        } catch {
          // KB write is best-effort — never block the place on a cache miss.
        }
      }
      return {
        place: { ...p, facts, imagery, verification: "data_verified" },
        tokensIn: usage.inputTokens ?? 0,
        tokensOut: usage.outputTokens ?? 0,
        modelId: mid,
        reused: false,
      };
    } catch {
      return { place: p, tokensIn: 0, tokensOut: 0, modelId: "", reused: false };
    }
  }

  // Process the targets concurrently (capped), so one slow place can't stall the
  // rest and the whole pass finishes promptly. Non-targets pass through untouched.
  const LIMIT = 5;
  const targets = places.filter(isTarget);
  const byId = new Map<string, PlaceDossier>();
  for (let i = 0; i < targets.length; i += LIMIT) {
    const results = await Promise.all(targets.slice(i, i + LIMIT).map(researchOne));
    for (const r of results) {
      byId.set(r.place.id, r.place);
      tokensIn += r.tokensIn;
      tokensOut += r.tokensOut;
      if (r.modelId) modelId = r.modelId;
      if (r.reused) reused++;
    }
  }
  const enriched: PlaceDossier[] = places.map((p) => byId.get(p.id) ?? p);

  await writeSpecSlice(gameId, { places: enriched });
  // Mode tail (pipeline run only): a game proceeds to Build (routing); a guide is
  // ready. A manual re-run (advance:false) just enriches new places, keeping status.
  if (opts.advance !== false) {
    if (spec.brief?.mode === "guide") {
      await setStage(gameId, "ready", "qa");
    } else {
      await setStage(gameId, "routing", "route");
    }
  }
  await appendAgentRun({
    gameId,
    agent: "chronicler",
    model: modelId || "claude-haiku-4-5-20251001",
    tokensIn,
    tokensOut,
    wrote: reused > 0 ? `facts (${reused} reused from KB)` : "facts",
  });
}
