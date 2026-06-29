import type { PillVariant } from "./widgets";

/** Maps a game's lifecycle status to a status-pill variant + human label. */
export function gameStatusPill(status: string): { variant: PillVariant; label: string } {
  switch (status) {
    case "published":
      return { variant: "ok", label: "Live" };
    case "approved":
      return { variant: "ok", label: "Approved" };
    case "in_review":
      return { variant: "rev", label: "In review" };
    case "changes_requested":
      return { variant: "warn", label: "Changes asked" };
    case "unpublished":
      return { variant: "warn", label: "Unpublished" };
    // AI creation pipeline (in-progress)
    case "scouting":
    case "places_review":
      return { variant: "rev", label: "Finding places" };
    case "researching":
      return { variant: "rev", label: "Researching" };
    case "routing":
    case "route_review":
      return { variant: "rev", label: "Routing" };
    case "story":
    case "story_review":
      return { variant: "rev", label: "Writing story" };
    case "steps":
    case "steps_review":
      return { variant: "rev", label: "Building steps" };
    case "media":
      return { variant: "rev", label: "Media" };
    case "merchants":
      return { variant: "rev", label: "Merchants" };
    case "localizing":
      return { variant: "rev", label: "Localizing" };
    case "qa":
      return { variant: "warn", label: "QA" };
    case "ready":
      return { variant: "ok", label: "Ready" };
    case "draft":
    default:
      return { variant: "rev", label: "Draft" };
  }
}

/** Whole hours elapsed since a timestamp, formatted like "9h". */
export function hoursWaiting(since: Date): string {
  const hours = Math.max(0, Math.round((Date.now() - since.getTime()) / 3_600_000));
  return `${hours}h`;
}
