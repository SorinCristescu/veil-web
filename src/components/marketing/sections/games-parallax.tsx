"use client";

import * as React from "react";
import Image from "next/image";
import { motion, useScroll, useSpring, useTransform, useReducedMotion } from "motion/react";
import { useT } from "@/components/language-provider";
import type { GameCard as GameCardData } from "@/lib/catalog";

/**
 * Landing "games" highlight, adapted from Aceternity's Hero Parallax.
 *
 * The head (eyebrow + heading + subheading) stays fixed in its normal position.
 * The parallax is anchored to the head, so it only begins once the head reaches
 * the middle of the viewport, then plays out as the head rises to the top. As it
 * scrolls, the card grid unfolds from a tilted 3D perspective (rotateX + rotateZ),
 * drifts up and fades from faint to full, while the two rows slide apart in
 * opposite directions.
 *
 * The stage is bounded to the page `.wrap` width and masked with a responsive
 * fade on both horizontal edges so the rows dissolve into the gutters.
 */
// Height of the fixed site header (SiteHeader is `h-[4.8rem]` ≈ 77px). The row
// drift freezes once the section's bottom passes just under it. Kept as a single
// const so the upcoming full-responsiveness pass can make it breakpoint-aware in
// one place.
const HEADER_OFFSET = "77px";

export function GamesParallaxSection({ games }: { games: GameCardData[] }) {
  const t = useT();
  const sectionRef = React.useRef<HTMLElement>(null);
  const headRef = React.useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  // Reveal (tilt / fade / overlay) is anchored to the head: 0 when the head's top
  // reaches 60% down the viewport (effect begins), 1 when it reaches the top.
  const { scrollYProgress: revealP } = useScroll({
    target: headRef,
    offset: ["start 60%", "start start"],
  });
  // Drift is anchored to the section and runs longer: it starts with the reveal and
  // keeps going until the section's bottom passes just under the fixed header
  // (h-[4.8rem] ≈ 77px), at which point it clamps — the rows stop on further scroll.
  const { scrollYProgress: driftP } = useScroll({
    target: sectionRef,
    offset: ["start 60%", `end ${HEADER_OFFSET}`],
  });
  // Aceternity's spring feel (stiff, lightly damped) smooths the scrubbing.
  const cfg = { stiffness: 200, damping: 30 } as const;
  const pr = useSpring(revealP, cfg);
  const pd = useSpring(driftP, cfg);

  const rotateX = useTransform(pr, [0, 0.8], [15, 0]);
  const rotateZ = useTransform(pr, [0, 0.8], [20, 0]);
  const revealY = useTransform(pr, [0, 0.8], [120, 0]);
  const rowsOpacity = useTransform(pr, [0, 0.7], [0.2, 1]);
  const overlayOpacity = useTransform(pr, [0, 0.7], [1, 0]);
  // Both rows drift on scroll, in opposite directions. Drift is in vw so it scales
  // across breakpoints.
  const x1 = useTransform(pd, [0, 1], ["0vw", "22vw"]);
  const x2 = useTransform(pd, [0, 1], ["0vw", "-22vw"]);
  const rowX = [x1, x2];

  const withCover = games.filter((g) => g.coverImageUrl);
  if (withCover.length === 0) return null;

  // Two rows, cycled from the available covers so each is wide enough to slide.
  // The first row carries more images than the second.
  const base = Math.max(4, Math.ceil(withCover.length / 2));
  const counts = [base + 3, base];
  const rows = counts.map((count, r) =>
    Array.from({ length: count }, (_, i) => withCover[(r * base + i) % withCover.length]),
  );

  return (
    <section className="gpx" id="games" ref={sectionRef}>
      <div className="gpx-head wrap" ref={headRef}>
        <p className="eyebrow">{t({ en: "The games", ro: "Jocurile" })}</p>
        <h2>{t({ en: "A city full of mysteries.", ro: "Un oraș plin de mistere." })}</h2>
        <p className="muted">
          {t({
            en: "Real places, real stories — pick one and start walking.",
            ro: "Locuri reale, povești reale — alege unul și pornește.",
          })}
        </p>
      </div>
      <div className="wrap gpx-stage">
        {!reduced ? (
          <motion.div className="gpx-overlay" style={{ opacity: overlayOpacity }} aria-hidden />
        ) : null}
        <motion.div
          className="gpx-rows"
          style={
            reduced
              ? undefined
              : { rotateX, rotateZ, y: revealY, opacity: rowsOpacity, transformPerspective: 1000 }
          }
        >
          {rows.map((row, ri) => (
            <motion.div
              key={ri}
              className={`gpx-row${ri % 2 === 1 ? " gpx-row-rev" : ""}`}
              style={reduced ? undefined : { x: rowX[ri] }}
            >
              {row.map((g, i) => (
                <Tile key={`${g.id}-${ri}-${i}`} game={g} />
              ))}
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

function Tile({ game }: { game: GameCardData }) {
  return (
    <div className="gpx-tile">
      {game.coverImageUrl ? (
        <Image
          src={game.coverImageUrl}
          alt={game.coverAlt ?? game.title}
          fill
          sizes="(max-width: 768px) 218px, 336px"
          className="gpx-img"
        />
      ) : null}
      <span className="gpx-tile-scrim" aria-hidden />
      <span className="gpx-tile-title">{game.title}</span>
      {/* Color filter over the entire card — sits above the title so the cast
          covers the cover, scrim, and the game title alike. */}
      <span className="gpx-tile-filter" aria-hidden />
    </div>
  );
}
