import "server-only";
import { z } from "zod";
import { generateStructured } from "@/server/ai/client";
import { readSpecUnsafe, writeSpecSlice, setStage, appendAgentRun } from "@/server/authoring/spec";
import type { GameStep, PlaceDossier } from "@/server/ai/spec";

// How many revise→playtest rounds before we ship the best effort (with the unresolved
// notes attached for the creator). Bounds cost + latency of the loop.
const MAX_ITERS = 2;
// Concurrency across stops (each stop runs its own independent loop).
const LIMIT = 4;

const clueSchema = z.object({
  clue: z.string(),
  answer: z.string(),
  acceptedAnswers: z.array(z.string()).default([]),
  hints: z.array(z.string()).default([]),
});
const verdictSchema = z.object({
  guess: z.string(),
  solvable: z.boolean(),
  ambiguity: z.number(),
  difficulty: z.number(),
  notes: z.string(),
});

const PUZZLE_SYSTEM = `You are the Veil Puzzle Designer. Given a REAL place with verified facts and its story
beat, write ONE location puzzle the player solves while standing at the place. The clue MUST be solvable by
observing the real place and/or reasoning from the verified facts — never require invented details. Return:
the clue (the riddle the player reads), a short expected answer (a word or phrase they'd type), a few accepted
answer variants, and 1-3 escalating hints. Keep it grounded, fair, unambiguous, and matched to the difficulty.`;

const PLAYTEST_SYSTEM = `You are the Veil Playtester — a player standing at a real place with ONLY the clue and
what you can observe (given as facts about the place). You are NOT told the intended answer. Try to solve the
clue. Return: your best-guess answer, whether the clue is fairly solvable on-site (solvable), an ambiguity
score 0-1 (how many different answers seem valid / how confusing), an estimated difficulty 1-5, and short notes
on any problem (unsolvable, ambiguous, multiple valid answers, too easy/hard) for the designer to fix.`;

type Usage = { tokensIn: number; tokensOut: number; modelId: string };

function placeContext(p: PlaceDossier): string {
  const facts = (p.facts ?? []).map((f) => `- ${f.text}`).join("\n");
  return `Place: ${p.name}${p.category ? ` (${p.category})` : ""}\n${facts || "- (no researched facts)"}`;
}

/**
 * S? Puzzle Designer ↔ Playtester (Build · Steps): for each stop, draft a grounded
 * clue then independently playtest it; revise on failure up to MAX_ITERS. Writes
 * `spec.steps` and advances to `steps_review`. Re-runnable (regenerate). The
 * Playtester only ever sees the clue + observable facts — never the answer.
 */
export async function runStepsmith(gameId: string): Promise<void> {
  const spec = await readSpecUnsafe(gameId);
  if (!spec) throw new Error("Steps: spec missing");
  const brief = spec.brief;
  if (!brief) throw new Error("Steps: brief missing");

  const ordered: PlaceDossier[] = (spec.places ?? []).filter((p) => p.selected);
  if (ordered.length === 0) throw new Error("Steps: no places to build puzzles for");
  const beatByPlace = new Map((spec.narrative?.beats ?? []).map((b) => [b.placeId, b.beat]));

  const usage: Usage = { tokensIn: 0, tokensOut: 0, modelId: "" };
  const track = (u: { inputTokens?: number; outputTokens?: number }, modelId: string) => {
    usage.tokensIn += u.inputTokens ?? 0;
    usage.tokensOut += u.outputTokens ?? 0;
    usage.modelId = modelId;
  };

  async function generateClue(p: PlaceDossier, beat: string | undefined, revise?: { clue: string; notes: string }) {
    const base = `${placeContext(p)}\n${beat ? `Story beat: ${beat}` : ""}\nDifficulty target (1-5): ${brief!.difficulty}`;
    const prompt = revise
      ? `${base}\n\nThe previous clue failed playtesting:\nPrevious clue: ${revise.clue}\nPlaytester notes: ${revise.notes}\n\nWrite an improved puzzle that fixes these problems.`
      : base;
    const { object, usage: u, modelId } = await generateStructured({
      tier: "sonnet",
      schema: clueSchema,
      system: PUZZLE_SYSTEM,
      temperature: 0.6,
      prompt,
    });
    track(u, modelId);
    return object;
  }

  async function playtest(p: PlaceDossier, clue: string) {
    const { object, usage: u, modelId } = await generateStructured({
      tier: "sonnet",
      schema: verdictSchema,
      system: PLAYTEST_SYSTEM,
      temperature: 0.4,
      prompt: `${placeContext(p)}\n\nClue: ${clue}\n\nSolve it.`,
    });
    track(u, modelId);
    return object;
  }

  // One stop's full loop: draft → playtest → (revise → playtest) until it passes.
  async function designOne(p: PlaceDossier): Promise<GameStep> {
    const beat = beatByPlace.get(p.id);
    let gen = await generateClue(p, beat);
    let verdict = await playtest(p, gen.clue);
    let iterations = 1;
    while (iterations < MAX_ITERS && !(verdict.solvable && verdict.ambiguity <= 0.4)) {
      gen = await generateClue(p, beat, { clue: gen.clue, notes: verdict.notes });
      verdict = await playtest(p, gen.clue);
      iterations++;
    }
    return {
      id: crypto.randomUUID(),
      placeId: p.id,
      clue: gen.clue,
      answer: gen.answer,
      acceptedAnswers: gen.acceptedAnswers,
      hints: gen.hints,
      difficulty: verdict.difficulty,
      playtest: {
        solvable: verdict.solvable,
        ambiguity: Math.max(0, Math.min(1, verdict.ambiguity)),
        difficulty: verdict.difficulty,
        iterations,
        notes: verdict.notes ? [verdict.notes] : [],
      },
    };
  }

  // Run stops concurrently (capped) so the whole batch finishes promptly.
  const steps: GameStep[] = [];
  for (let i = 0; i < ordered.length; i += LIMIT) {
    const batch = await Promise.all(ordered.slice(i, i + LIMIT).map(designOne));
    steps.push(...batch);
  }

  await writeSpecSlice(gameId, { steps });
  await setStage(gameId, "steps_review", "steps");
  await appendAgentRun({
    gameId,
    agent: "stepsmith",
    model: usage.modelId,
    tokensIn: usage.tokensIn,
    tokensOut: usage.tokensOut,
    wrote: "steps",
  });
}
