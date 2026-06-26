import { Compass, Hammer, Sparkles, Rocket, type LucideIcon } from "lucide-react";

/**
 * The 11 creation stages grouped into the 4 toolbar phases (Setup · Build ·
 * Polish · Ship). Maps the game's `status` to the active phase + stage so the
 * workspace can restore the exact place on load (resumability).
 */

export type PhaseId = "setup" | "build" | "polish" | "ship";

export interface StageDef {
  id: string;
  title: string;
  /** Statuses that mean "this stage is the active one". */
  statuses: string[];
}

export interface PhaseDef {
  id: PhaseId;
  title: string;
  icon: LucideIcon;
  stages: StageDef[];
}

export const PHASES: PhaseDef[] = [
  {
    id: "setup",
    title: "Setup",
    icon: Compass,
    stages: [
      { id: "brief", title: "Brief", statuses: ["draft"] },
      { id: "places", title: "Places", statuses: ["scouting", "places_review"] },
      { id: "research", title: "Research", statuses: ["researching"] },
    ],
  },
  {
    id: "build",
    title: "Build",
    icon: Hammer,
    stages: [
      { id: "route", title: "Route", statuses: ["routing", "route_review"] },
      { id: "story", title: "Story", statuses: ["story", "story_review"] },
      { id: "steps", title: "Steps", statuses: ["steps", "steps_review"] },
    ],
  },
  {
    id: "polish",
    title: "Polish",
    icon: Sparkles,
    stages: [
      { id: "media", title: "Media", statuses: ["media"] },
      { id: "merchants", title: "Merchants", statuses: ["merchants"] },
      { id: "localize", title: "Localize", statuses: ["localizing"] },
    ],
  },
  {
    id: "ship",
    title: "Ship",
    icon: Rocket,
    stages: [
      { id: "qa", title: "QA", statuses: ["qa", "ready"] },
      { id: "submit", title: "Submit", statuses: ["in_review", "changes_requested", "approved", "published", "unpublished"] },
    ],
  },
];

const ALL_STAGES = PHASES.flatMap((p) => p.stages.map((s) => ({ phaseId: p.id, stage: s })));

/** Ordered list of every status that has been reached up to and including `status`. */
const STATUS_ORDER = PHASES.flatMap((p) => p.stages).flatMap((s) => s.statuses);

/** Which phase + stage a status belongs to (for restoring the workspace view). */
export function locateStatus(status: string | null | undefined): { phaseId: PhaseId; stageId: string } {
  const found = ALL_STAGES.find((x) => x.stage.statuses.includes(status ?? "draft"));
  if (found) return { phaseId: found.phaseId, stageId: found.stage.id };
  return { phaseId: "setup", stageId: "brief" };
}

/** True if `target` stage is at or before the current `status` (i.e. reachable). */
export function isStageReached(stageStatuses: string[], status: string | null | undefined): boolean {
  const cur = STATUS_ORDER.indexOf(status ?? "draft");
  const tgt = Math.min(...stageStatuses.map((s) => STATUS_ORDER.indexOf(s)).filter((i) => i >= 0));
  if (cur < 0 || !Number.isFinite(tgt)) return false;
  return tgt <= cur;
}

/** True only when the current status is strictly PAST all of a stage's statuses
 *  (i.e. the stage is finished — not the in-progress/current one). */
export function isStageComplete(stageStatuses: string[], status: string | null | undefined): boolean {
  const cur = STATUS_ORDER.indexOf(status ?? "draft");
  const idxs = stageStatuses.map((s) => STATUS_ORDER.indexOf(s)).filter((i) => i >= 0);
  if (cur < 0 || idxs.length === 0) return false;
  return cur > Math.max(...idxs);
}

export function phaseById(id: string): PhaseDef | undefined {
  return PHASES.find((p) => p.id === id);
}
