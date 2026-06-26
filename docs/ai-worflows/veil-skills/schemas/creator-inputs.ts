/**
 * CreatorInputs — the structured "injection" the crew runs on.
 *
 * Everything the creator provides (Studio forms + free-text chat) is normalized
 * by the Intake agent into this object. In AUTO mode these values also
 * pre-answer the pipeline checkpoints, so the crew can run unattended.
 *
 * One CreatorInputs can carry many ScenarioIdeas (e.g. "build these 10").
 */

export type ProductMode = 'full' | 'storyteller';
//  full        = multi-step AR escape game (clues, geofences, leaderboard)
//  storyteller = city-guide / narration only (POIs + history + route, no puzzles)

export type Autonomy = 'interactive' | 'assisted' | 'auto';
//  interactive = pause at every checkpoint (creator approves each)
//  assisted    = auto-pass when confident, pause only on low confidence
//  auto        = run unattended; only stop on hard blockers (see autonomy-policy)

export interface Area {
  center?: [number, number];
  radiusM?: number;
  polygon?: [number, number][];
  neighbourhood?: string; // human label; geocoded by Intake
}

export interface ScenarioIdea {
  ref: string;                 // creator's id for this idea ("idea-3")
  title?: string;
  city: string;
  area: Area;
  theme: string;               // "Cold-War espionage", "haunted old town"...
  audience: 'family' | 'adults' | 'tourists' | 'locals';
  difficulty?: 1 | 2 | 3 | 4 | 5;        // full mode only
  targetSteps?: number;                   // full mode (default 6)
  targetDurationMin?: number;             // default 90 (full) / 60 (storyteller)
  tone?: string;
  mustInclude?: string[];                 // named places/themes to try to use
  avoid?: string[];                       // "stairs", "bars", specific areas
  languages?: ('ro' | 'en')[];
  seedNotes?: string;                     // free text from chat for this idea
}

/** Defaults applied to every idea in the batch unless the idea overrides. */
export interface BatchDefaults {
  languages: ('ro' | 'en')[];
  audience?: ScenarioIdea['audience'];
  difficulty?: ScenarioIdea['difficulty'];
  targetSteps?: number;
  arStyle?: 'luminous-ghost' | 'historical-figure' | 'narrator-voice';
  brandVoice?: string;                    // keeps narration on-brand, fights homogenization
  budgetCeilingUsd?: number;              // per game
}

/** Thresholds that let AUTO/ASSISTED mode self-approve checkpoints. */
export interface ApprovalPolicy {
  minPlacesFound: number;                 // else escalate "widen area"
  minStoryPotential: number;              // 0-1 scout score to accept a place
  maxRouteKm: number;                     // else escalate
  maxRouteWalkMin: number;
  requireVisionVerifiedFeatures: boolean; // clues must use vision-verified features
  minPlaytestPassRate: number;            // 0-1 across steps (full mode)
  maxCriticIterations: number;            // puzzle<->playtester loop cap
  maxAreaRisk: 'low' | 'med' | 'high';    // QA safety ceiling
  autoApproveBelowRiskScore: number;      // 0-1 composite QA risk
}

export interface CreatorInputs {
  createdBy: string;
  mode: ProductMode;
  autonomy: Autonomy;
  ideas: ScenarioIdea[];                  // 1..N (your "10 ideas")
  defaults: BatchDefaults;
  policy: ApprovalPolicy;
  chat?: string;                          // raw steering text; Intake folds it in
}
