import { Skeleton } from "@/components/ui/skeleton";

/**
 * Loading placeholder for a single catalog GameCard. Reuses the `.cat-card`
 * shell (same min-height, padding, radius) so the real card swaps in without
 * layout shift; the body holds a city-badge + title skeleton at the bottom,
 * mirroring GameCard's structure.
 */
export function GameCardSkeleton() {
  return (
    <div className="cat-card cat-card-skeleton" aria-hidden>
      <div className="cat-card-body">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="mt-3 h-7 w-3/4" />
      </div>
    </div>
  );
}

/**
 * Grid of skeleton cards laid out exactly like ParallaxGrid (responsive
 * 4/3/2/1 columns), used as the Suspense fallback while the games list loads.
 */
export function GamesGridSkeleton({ count = 8 }: { count?: number }) {
  return (
    <div className="cat-parallax" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <GameCardSkeleton key={i} />
      ))}
    </div>
  );
}
