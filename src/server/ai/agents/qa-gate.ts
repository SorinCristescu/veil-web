import "server-only";
import { z } from "zod";
import { generateStructured } from "@/server/ai/client";
import { readSpecUnsafe, writeSpecSlice, setStage, appendAgentRun } from "@/server/authoring/spec";
import type { GameStep, PlaceDossier, QaReport } from "@/server/ai/spec";

const statusEnum = z.enum(["pass", "warn", "fail"]);
const reviewSchema = z.object({
  safety: statusEnum,
  safetyNotes: z.string(),
  ageAppropriate: statusEnum,
  ageNotes: z.string(),
  coherence: statusEnum,
  coherenceNotes: z.string(),
  blockingIssues: z.array(z.string()).default([]),
});

const QA_SYSTEM = `You are the Veil QA, Safety & Fact-Check reviewer — the final gate before a city game is
submitted. You are given the brief, the route stops with their verified facts, the story, and each stop's
puzzle (clue + answer). Judge the game on three axes: SAFETY (does any clue send a player somewhere unsafe,
ask them to climb/trespass/cross traffic, or rely on something hazardous?), AGE-APPROPRIATENESS (is the
content suitable for the stated audience?), and COHERENCE (do the story and puzzles fit together and stay
grounded in the real places?). For each axis return pass/warn/fail with a one-sentence note. List any
hard BLOCKING issues that must be fixed before submission — be strict about safety, lenient about polish.`;

const stepPasses = (s: GameStep) => !!s.playtest?.solvable && (s.playtest?.ambiguity ?? 1) <= 0.4;

/**
 * S? QA / Safety / Fact-Check gate (Ship · QA): a hard readiness gate over the whole
 * game. Runs deterministic checks (completeness, playtest solvability, grounding,
 * route length) + an LLM safety/age/coherence review, writes `spec.qa`, and advances
 * to `ready` only when there are no blocking issues. Re-runnable.
 */
export async function runQaGate(gameId: string): Promise<void> {
  const spec = await readSpecUnsafe(gameId);
  if (!spec) throw new Error("QA: spec missing");
  const brief = spec.brief;
  if (!brief) throw new Error("QA: brief missing");

  const stops: PlaceDossier[] = (spec.places ?? []).filter((p) => p.selected);
  const steps = spec.steps ?? [];
  const narrative = spec.narrative;
  const stepByPlace = new Map(steps.map((s) => [s.placeId, s]));

  const checks: QaReport["checks"] = [];
  const blocking: string[] = [];

  // ── Deterministic checks ──────────────────────────────────────────────────
  const missing = stops.filter((p) => !stepByPlace.has(p.id));
  checks.push({
    key: "completeness",
    label: "Every stop has a puzzle",
    status: missing.length ? "fail" : "pass",
    detail: missing.length ? `${missing.length} stop(s) without a puzzle` : undefined,
  });
  if (missing.length) blocking.push(`${missing.length} stop(s) have no puzzle yet.`);

  checks.push({
    key: "route",
    label: "Route has at least 2 stops",
    status: stops.length >= 2 ? "pass" : "fail",
    detail: stops.length < 2 ? `only ${stops.length} stop(s)` : undefined,
  });
  if (stops.length < 2) blocking.push("A game needs at least 2 stops.");

  const unsolvable = steps.filter((s) => !stepPasses(s));
  checks.push({
    key: "solvability",
    label: "Puzzles pass playtesting",
    status: unsolvable.length ? "fail" : "pass",
    detail: unsolvable.length ? `${unsolvable.length} puzzle(s) did not pass` : undefined,
  });
  if (unsolvable.length) blocking.push(`${unsolvable.length} puzzle(s) did not pass playtesting — regenerate or edit them.`);

  const unresearched = stops.filter((p) => !(p.facts?.length ?? 0));
  checks.push({
    key: "grounding",
    label: "Stops are researched (cited facts)",
    status: unresearched.length ? "warn" : "pass",
    detail: unresearched.length ? `${unresearched.length} stop(s) without facts` : undefined,
  });

  checks.push({ key: "story", label: "Story drafted", status: narrative ? "pass" : "warn" });

  // ── LLM safety / age / coherence review ───────────────────────────────────
  const stopLines = stops
    .map((p, i) => {
      const step = stepByPlace.get(p.id);
      const facts = (p.facts ?? []).map((f) => f.text).join("; ");
      return `${i + 1}. ${p.name}\n   facts: ${facts || "(none)"}\n   clue: ${step?.clue ?? "(no puzzle)"}\n   answer: ${step?.answer ?? "—"}`;
    })
    .join("\n");
  const { object, usage, modelId } = await generateStructured({
    tier: "sonnet",
    schema: reviewSchema,
    system: QA_SYSTEM,
    temperature: 0.2,
    prompt: `Theme: ${brief.theme}
Audience: ${brief.audience}
Story: ${narrative ? `${narrative.title} — ${narrative.logline}` : "(none drafted)"}

Stops:
${stopLines}`,
  });

  checks.push({ key: "safety", label: "Safety", status: object.safety, detail: object.safetyNotes });
  checks.push({ key: "age", label: `Suitable for ${brief.audience}`, status: object.ageAppropriate, detail: object.ageNotes });
  checks.push({ key: "coherence", label: "Story & puzzles cohere", status: object.coherence, detail: object.coherenceNotes });
  blocking.push(...object.blockingIssues);
  if (object.safety === "fail") blocking.push(object.safetyNotes || "Safety review failed.");
  if (object.ageAppropriate === "fail") blocking.push(object.ageNotes || "Not appropriate for the audience.");

  // ── Score + verdict ───────────────────────────────────────────────────────
  const score = Math.round(
    (checks.reduce((a, c) => a + (c.status === "pass" ? 1 : c.status === "warn" ? 0.5 : 0), 0) / checks.length) * 100,
  );
  const blockingIssues = Array.from(new Set(blocking));
  const ready = blockingIssues.length === 0 && stops.length > 0;

  const qa: QaReport = { checks, blockingIssues, readiness: score, ready, generatedAt: new Date().toISOString() };
  await writeSpecSlice(gameId, { qa });
  // Hard gate: only advance to `ready` when nothing blocks; otherwise stay in QA.
  await setStage(gameId, ready ? "ready" : "qa", "qa");
  await appendAgentRun({
    gameId,
    agent: "qa-gate",
    model: modelId,
    tokensIn: usage.inputTokens ?? 0,
    tokensOut: usage.outputTokens ?? 0,
    wrote: "qa",
  });
}
