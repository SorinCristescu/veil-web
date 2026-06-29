/**
 * Landing intro choreography — absolute delays (seconds) from page load.
 * The components all mount together, so absolute delays keep them in sync with
 * the GSAP veil timeline in veil-intro.tsx:
 *
 *   0.0s   the Veil mark draws on (exterior V, then interior V)
 *  ~1.6s   mark collapses to a point
 *  ~2.0s   point → vertical line → full-screen sheet
 *  ~3.4s   the sheet parts; the page is revealed
 *   3.5s   heading animates in (text-generate effect)
 *   5.0s   the accent line "Reveal it." animates in (≈1s after the heading)
 *  ~6.4s   the rest of the hero staggers in (≈1s later)
 *  ~7.6s   the header appears last (≈1s later), with the same reveal
 *
 * The beats after the reveal are paced ~1s apart per the design brief; tune the
 * five numbers below to tighten or loosen the whole sequence.
 */
export const INTRO = {
  veilReveal: 3.4,
  heading: 3.5,
  headingStagger: 0.1,
  reveal: 5.0,
  heroStart: 6.4,
  heroStagger: 0.14,
  header: 7.6,
} as const;

/** Delay for the i-th hero element in the post-heading stagger. */
export function heroDelay(i: number): number {
  return INTRO.heroStart + i * INTRO.heroStagger;
}
