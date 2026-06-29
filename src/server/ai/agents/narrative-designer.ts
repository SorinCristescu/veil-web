import "server-only";
import { z } from "zod";
import { generateStructured } from "@/server/ai/client";
import { readSpecUnsafe, writeSpecSlice, setStage, appendAgentRun } from "@/server/authoring/spec";
import type { Narrative, PlaceDossier } from "@/server/ai/spec";

// The model picks beats BY INDEX into the ordered place list — never inventing ids
// or places — and we map indices back to real placeIds (grounding, like the Scout).
const designSchema = z.object({
  title: z.string(),
  logline: z.string(),
  synopsis: z.string(),
  themeTags: z.array(z.string()).default([]),
  beats: z.array(
    z.object({
      index: z.number().int(),
      beat: z.string(),
      reveal: z.string().optional(),
    }),
  ),
});

const NARRATIVE_SYSTEM = `You are the Veil Narrative Designer. You weave a single, cohesive story that a
player experiences while walking a real route through a city, stop by stop. You are given the ordered
stops with VERIFIED facts about each real place. CRITICAL: ground the story in those facts — never invent
history, places, or features that aren't supported. Write one story beat per stop (reference stops only by
their given index), advancing a connected arc from the first stop to the last. Keep each beat 1-3 sentences,
vivid and in the requested tone, suitable for the audience. The "reveal" is the small truth or clue the stop
uncovers. Also return a title, a one-line logline, a short synopsis, and a few theme tags.`;

/**
 * S? Narrative Designer (Build · Story): drafts a grounded story over the chosen
 * route. Reads the brief (theme/audience/tone/voice) + the ordered, researched
 * places; writes `spec.narrative` with one beat per place and advances the game to
 * `story_review` for the creator to approve. Re-runnable (regenerate).
 */
export async function runNarrativeDesigner(gameId: string): Promise<void> {
  const spec = await readSpecUnsafe(gameId);
  if (!spec) throw new Error("Narrative: spec missing");
  const brief = spec.brief;
  if (!brief) throw new Error("Narrative: brief missing");

  // The route = the chosen places in their stored order.
  const ordered: PlaceDossier[] = (spec.places ?? []).filter((p) => p.selected);
  if (ordered.length === 0) throw new Error("Narrative: no places to write a story for");

  const stops = ordered
    .map((p, i) => {
      const facts = (p.facts ?? []).map((f) => `- ${f.text}`).join("\n");
      return `${i}. ${p.name}${p.category ? ` (${p.category})` : ""}\n${facts || "- (no researched facts)"}`;
    })
    .join("\n\n");

  const { object, usage, modelId } = await generateStructured({
    tier: "sonnet",
    schema: designSchema,
    system: NARRATIVE_SYSTEM,
    temperature: 0.7,
    prompt: `Theme: ${brief.theme}
Audience: ${brief.audience}
Difficulty (1-5): ${brief.difficulty}
${brief.tone ? `Tone: ${brief.tone}` : ""}
${brief.brandVoice ? `Brand voice: ${brief.brandVoice}` : ""}

Ordered stops (write one beat per stop, in this order):

${stops}`,
  });

  // Map beats back to real placeIds by index; keep only valid, in-range beats.
  const beats = object.beats
    .filter((b) => b.index >= 0 && b.index < ordered.length)
    .map((b) => ({ placeId: ordered[b.index].id, beat: b.beat, reveal: b.reveal }));

  const narrative: Narrative = {
    title: object.title,
    logline: object.logline,
    synopsis: object.synopsis,
    beats,
    themeTags: object.themeTags ?? [],
    generatedAt: new Date().toISOString(),
  };

  await writeSpecSlice(gameId, { narrative });
  await setStage(gameId, "story_review", "story");
  await appendAgentRun({
    gameId,
    agent: "narrative-designer",
    model: modelId,
    tokensIn: usage.inputTokens ?? 0,
    tokensOut: usage.outputTokens ?? 0,
    wrote: "narrative",
  });
}
