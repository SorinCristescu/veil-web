"use client";

import * as React from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

/**
 * Veil intro — the landing's opening choreography, driven by GSAP.
 *
 *   1. the Veil "V" mark draws itself on a full-screen backdrop, stroke by
 *      stroke: the exterior V first, then the interior V (line-art draw-on).
 *   2. the drawn mark collapses into a single glowing point at centre.
 *   3. the point stretches into a vertical line (up + down)…
 *   4. …then expands horizontally to a full-screen sheet…
 *   5. …which splits at the middle and parts outward, revealing the page.
 *
 * Rendered over first paint so the page never flashes in un-veiled; removed
 * from the tree the moment the timeline completes. Skipped entirely under
 * prefers-reduced-motion (the overlay is hidden via CSS, then dropped).
 *
 * Paths come from the Veil marker (public/brand/veil-marker.svg); the mark's
 * two sub-paths are split here so they can be drawn in sequence. `pathLength=1`
 * normalises each path so the dash can be hidden in CSS without measuring,
 * which also keeps the mark hidden during SSR (no draw-on flash).
 */
const OUTER_V =
  "M9.33151 9.26786 L8.22835 7.46484 H5.16797 L10.0195 15.0683 L14.9304 7.46484 H11.9056 L11.1057 8.69848 L10.0195 10.4185";
const INNER_V = "M11.1057 8.69848 H12.5224 L10.0195 12.7078 L7.49291 8.69848";

export function VeilIntro() {
  const [done, setDone] = React.useState(false);
  const root = React.useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      // Honour reduced motion: no intro, reveal the page immediately.
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        setDone(true);
        return;
      }

      const w = window.innerWidth;
      const h = window.innerHeight;
      const tl = gsap.timeline({ onComplete: () => setDone(true) });

      tl
        // 1 — draw the mark: exterior V, then interior V.
        .to(".vi-outer", { strokeDashoffset: 0, duration: 0.9, ease: "power1.inOut" }, 0)
        .to(".vi-inner", { strokeDashoffset: 0, duration: 0.7, ease: "power1.inOut" }, 0.8)
        // 2 — collapse the mark into a glowing point at centre.
        .to(".vi-svg", { scale: 0.32, opacity: 0, duration: 0.4, ease: "power2.in" }, 1.62)
        .fromTo(
          ".vi-core",
          { width: 0, height: 0, opacity: 0 },
          { width: 6, height: 6, opacity: 1, duration: 0.28, ease: "back.out(2.5)" },
          1.74,
        )
        // 3 — point → vertical line (grows up and down from centre).
        .set(".vi-core", { boxShadow: "none", borderRadius: 2 }, 2.04)
        .to(".vi-core", { height: h, duration: 0.42, ease: "power3.inOut" }, 2.04)
        // 4 — line → full-screen sheet (grows left and right from centre).
        .to(".vi-core", { width: w, borderRadius: 0, duration: 0.46, ease: "power3.inOut" }, 2.46)
        // 5 — hand the sheet to the two halves, drop the backdrop, and part.
        .set(".vi-half", { opacity: 1 }, 2.92)
        .set(".vi-core", { opacity: 0 }, 2.92)
        // The overlay is the scope root itself (not a descendant), so target the
        // node directly — dropping its backdrop lets the page show as we part.
        .set(root.current, { backgroundColor: "transparent" }, 2.92)
        // Each half retracts toward its own outer edge, so the page is revealed
        // from the middle outward. Origins set explicitly (not via CSS) so GSAP
        // can't substitute its centre default.
        .to(".vi-half.left", { scaleX: 0, transformOrigin: "left center", duration: 0.62, ease: "power4.inOut" }, 2.94)
        .to(".vi-half.right", { scaleX: 0, transformOrigin: "right center", duration: 0.62, ease: "power4.inOut" }, 2.94);
    },
    { scope: root },
  );

  if (done) return null;

  return (
    <div className="vi-overlay" ref={root} aria-hidden>
      <svg className="vi-svg" viewBox="4.6 6.9 10.85 8.75" fill="none">
        <path className="vi-outer" pathLength={1} d={OUTER_V} />
        <path className="vi-inner" pathLength={1} d={INNER_V} />
      </svg>
      <div className="vi-core" />
      <div className="vi-half left" />
      <div className="vi-half right" />
    </div>
  );
}
