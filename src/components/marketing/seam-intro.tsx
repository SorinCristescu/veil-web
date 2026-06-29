"use client";

import * as React from "react";

/**
 * "Seam of light" entry animation:
 *  1. a point in the middle of the screen
 *  2. extends into a vertical line (up + down)
 *  3. expands horizontally (left + right) to fill the screen
 *  4. splits in the middle and the two halves retract outward, parting like a
 *     veil to reveal the page.
 *
 * Rendered during SSR so it covers first paint; removed once it completes.
 * Skipped entirely under prefers-reduced-motion (hidden via CSS, then dropped).
 */
export function SeamIntro() {
  const [done, setDone] = React.useState(false);

  React.useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDone(true);
      return;
    }
    const t = window.setTimeout(() => setDone(true), 1500);
    return () => window.clearTimeout(t);
  }, []);

  if (done) return null;
  return (
    <div className="veil-seam" aria-hidden>
      <div className="veil-seam-core" />
      <div className="veil-seam-half left" />
      <div className="veil-seam-half right" />
    </div>
  );
}
