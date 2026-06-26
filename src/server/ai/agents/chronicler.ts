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
export async function runChronicler(gameId: string, opts: { advance?: boolean } = {}): Promise<void> {
  const spec = await readSpecUnsafe(gameId);
  if (!spec) throw new Error("Chronicler: spec missing");
  const city = spec.brief?.city ?? "";
  const places = spec.places ?? [];

  let tokensIn = 0;
  let tokensOut = 0;
  let modelId = "";
  let reused = 0;
  const nowIso = new Date().toISOString();

  // Shared knowledge base: reuse dossiers already researched for these real places
  // in ANY game/guide — so we never re-research (and re-pay for) the same place.
  const targetKeys = places
    .filter((p) => !isResearched(p))
    .map((p) => keyForRefs(p.refs))
    .filter((k): k is string => !!k);
  const cache = await getKnowledge(targetKeys);

  const enriched: PlaceDossier[] = [];
  for (const p of places) {
    if (isResearched(p)) {
      enriched.push(p); // already done — never re-research (idempotent)
      continue;
    }
    const key = keyForRefs(p.refs);

    // 1) Cache hit — reuse the shared dossier, zero LLM/API cost.
    const known = key ? cache.get(key) : undefined;
    if (known && (known.facts?.length ?? 0) > 0) {
      reused++;
      enriched.push({
        ...p,
        facts: known.facts,
        features: known.features?.length ? known.features : p.features,
        imagery: known.imagery?.length ? known.imagery : p.imagery,
        verification: "data_verified",
      });
      continue;
    }

    // 2) Miss — research it, then write the dossier back to the shared KB.
    const found = await fetchPlaceFacts({ name: p.name, city });
    if (!found?.extract) {
      enriched.push(p);
      continue;
    }
    try {
      const { object, usage, modelId: mid } = await generateStructured({
        tier: "haiku",
        schema: distillSchema,
        system: CHRONICLER_SYSTEM,
        prompt: `Place: ${p.name}${found.description ? ` — ${found.description}` : ""}\n\nExtract:\n${found.extract}`,
      });
      tokensIn += usage.inputTokens ?? 0;
      tokensOut += usage.outputTokens ?? 0;
      modelId = mid;
      const source = { kind: "wikipedia" as const, ref: found.sourceUrl, retrievedAt: nowIso };
      const facts = object.facts.map((f) => ({
        text: f.text,
        source,
        confidence: f.confidence,
        verification: "data_verified" as const,
      }));
      const imagery = found.imageUrl ? [{ provider: "wikipedia" as const, url: found.imageUrl }] : p.imagery ?? [];
      enriched.push({ ...p, facts, imagery, verification: "data_verified" });
      if (key) {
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
      }
    } catch {
      enriched.push(p); // leave unresearched; a later re-run can retry
    }
  }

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
