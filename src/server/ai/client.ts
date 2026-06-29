import "server-only";
import { createAnthropic } from "@ai-sdk/anthropic";
import { generateObject } from "ai";
import type { z } from "zod";
import { requireEnv } from "@/env";

/**
 * Claude access for the agent pipeline. Model tiers follow
 * docs/ai-worflows/Veil_Agent_Prompts_README.md:
 *   - haiku  : cheap extraction/formatting (Intake, Polyglot, routing/extraction)
 *   - sonnet : default + vision (Scout, Chronicler, Lens, Riddlesmith, Warden)
 *   - opus   : premium narrative / hardest critique (Loreweaver)
 */
export type ModelTier = "haiku" | "sonnet" | "opus";

const MODEL_IDS: Record<ModelTier, string> = {
  haiku: "claude-haiku-4-5-20251001",
  sonnet: "claude-sonnet-4-6",
  opus: "claude-opus-4-8",
};

let _anthropic: ReturnType<typeof createAnthropic> | null = null;
function provider() {
  if (!_anthropic) _anthropic = createAnthropic({ apiKey: requireEnv("ANTHROPIC_API_KEY") });
  return _anthropic;
}

export function model(tier: ModelTier) {
  return provider()(MODEL_IDS[tier]);
}

export interface StructuredResult<T> {
  object: T;
  /** Token usage for provenance (agent_runs) + budget accounting. */
  usage: { inputTokens: number; outputTokens: number; totalTokens: number };
  modelId: string;
}

/**
 * Run an agent: a system prompt + injected user content → validated JSON object
 * matching `schema`. Returns the object plus usage for provenance/cost.
 */
export async function generateStructured<T>(opts: {
  tier: ModelTier;
  schema: z.ZodType<T>;
  system: string;
  prompt: string;
  temperature?: number;
  /** Hard ceiling so a stalled request can never hang an agent (default 45s). */
  timeoutMs?: number;
}): Promise<StructuredResult<T>> {
  const { tier, schema, system, prompt, temperature } = opts;
  const result = await generateObject({
    model: model(tier),
    schema,
    system,
    prompt,
    temperature: temperature ?? 0,
    maxRetries: 2,
    abortSignal: AbortSignal.timeout(opts.timeoutMs ?? 45_000),
  });
  const usage = result.usage;
  return {
    object: result.object,
    usage: {
      inputTokens: usage.inputTokens ?? 0,
      outputTokens: usage.outputTokens ?? 0,
      totalTokens: usage.totalTokens ?? 0,
    },
    modelId: MODEL_IDS[tier],
  };
}
