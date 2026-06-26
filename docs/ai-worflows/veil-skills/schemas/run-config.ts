import type { ProductMode, Autonomy, ApprovalPolicy } from './creator-inputs';

/** Per-game runtime config derived from CreatorInputs for ONE ScenarioIdea. */
export interface RunConfig {
  specId: string;
  ideaRef: string;
  mode: ProductMode;
  autonomy: Autonomy;
  policy: ApprovalPolicy;
  languages: ('ro' | 'en')[];
  budgetCeilingUsd: number;
  maxCriticIterations: number;
}

/** Which agents run, by mode. Storyteller skips the puzzle/AR-puzzle path. */
export const AGENTS_BY_MODE: Record<ProductMode, string[]> = {
  full: [
    'intake','location-scout','researcher','vision-verifier','route-planner',
    'narrative-designer','puzzle-designer','playtester','ar-director',
    'merchant-matchmaker','localizer','qa-gate',
  ],
  storyteller: [
    'intake','location-scout','researcher','vision-verifier','route-planner',
    'narrative-designer','localizer','qa-gate',
  ],
};

/** Checkpoints, and whether AUTO mode may resolve them via policy. */
export const CHECKPOINTS = [
  { after: 'location-scout',     gate: 'places', autoResolvable: true  },
  { after: 'route-planner',      gate: 'route',  autoResolvable: true  },
  { after: 'narrative-designer', gate: 'story',  autoResolvable: true  },
  { after: 'playtester',         gate: 'steps',  autoResolvable: true  }, // full only
  { after: 'qa-gate',            gate: 'submit', autoResolvable: false }, // creator/admin always
] as const;
