import "server-only";
import { z } from "zod";
import { generateStructured } from "@/server/ai/client";
import { briefSchema, type Brief, type CreationMode } from "@/server/ai/spec";

/** Raw brief from the New-Game form (structured fields + optional free-text notes). */
export interface RawBriefInput {
  mode?: CreationMode;
  title?: string;
  cityName: string;
  neighbourhood?: string;
  radiusM?: number;
  theme: string;
  audience: "family" | "adults" | "tourists" | "locals";
  difficulty: number;
  targetSteps: number;
  targetDurationMin: number;
  languages: ("ro" | "en")[];
  tone?: string;
  brandVoice?: string;
  mustInclude?: string[];
  avoid?: string[];
  seedNotes?: string;
}

const enrichmentSchema = z.object({
  mustInclude: z.array(z.string()).default([]),
  avoid: z.array(z.string()).default([]),
  tone: z.string().optional(),
});

const INTAKE_SYSTEM = `You are the Veil Intake agent. From a creator's free-text notes, extract only
concrete, real constraints for building a city game: specific places/themes to include (mustInclude),
things to avoid (stairs, bars, areas — avoid), and a tone phrase. Do not invent places. Return empty
arrays if nothing concrete is stated.`;

/**
 * Normalizes the brief form into a validated Brief. When free-text notes are
 * present, a cheap LLM pass extracts extra mustInclude/avoid/tone hints; this is
 * best-effort and never blocks creation.
 */
export async function runIntake(input: RawBriefInput): Promise<Brief> {
  const base = {
    mode: input.mode ?? "game",
    title: input.title?.trim() || undefined,
    city: input.cityName,
    area: {
      neighbourhood: input.neighbourhood?.trim() || undefined,
      radiusM: input.radiusM,
    },
    theme: input.theme,
    audience: input.audience,
    difficulty: input.difficulty,
    targetSteps: input.targetSteps,
    targetDurationMin: input.targetDurationMin,
    languages: input.languages,
    tone: input.tone?.trim() || undefined,
    brandVoice: input.brandVoice?.trim() || undefined,
    mustInclude: input.mustInclude?.filter(Boolean),
    avoid: input.avoid?.filter(Boolean),
    seedNotes: input.seedNotes?.trim() || undefined,
  };

  if (base.seedNotes) {
    try {
      const { object } = await generateStructured({
        tier: "haiku",
        schema: enrichmentSchema,
        system: INTAKE_SYSTEM,
        prompt: base.seedNotes,
      });
      base.mustInclude = Array.from(new Set([...(base.mustInclude ?? []), ...object.mustInclude]));
      base.avoid = Array.from(new Set([...(base.avoid ?? []), ...object.avoid]));
      base.tone = base.tone ?? object.tone;
    } catch {
      // Enrichment is optional — fall back to the structured form alone.
    }
  }

  return briefSchema.parse(base);
}
