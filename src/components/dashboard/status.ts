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
