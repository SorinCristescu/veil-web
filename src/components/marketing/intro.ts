/**
 * Landing intro choreography — absolute delays (seconds) from page load.
 * The components all mount together, so absolute delays keep them in sync:
 *
 *   0.0s   veil intro plays (point → vertical line → horizontal expand → part)
 *  ~1.4s   veil fully parted; page shows only the background
 *   1.5s   heading animates in (text-generate effect)
 *  ~2.8s   the rest of the hero staggers in
 *  ~3.9s   the header appears last, with the same reveal
 */
export const INTRO = {
  veilDuration: 1.4,
  heading: 1.5,
  headingStagger: 0.12,
  heroStart: 2.8,
  heroStagger: 0.14,
  header: 3.9,
} as const;

/** Delay for the i-th hero element in the post-heading stagger. */
export function heroDelay(i: number): number {
  return INTRO.heroStart + i * INTRO.heroStagger;
}
