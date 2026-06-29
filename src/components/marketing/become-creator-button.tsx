"use client";

import * as React from "react";
import Link from "next/link";
import { FlipWords } from "@/components/ui/flip-words";

/**
 * "Become a creator" CTA: a bordered button whose label flips through a few
 * prompts; on hover it settles on the static destination label.
 */
export function BecomeCreatorButton({
  href = "/studio",
  words,
  hoverLabel,
}: {
  href?: string;
  words: string[];
  hoverLabel: string;
}) {
  const [hover, setHover] = React.useState(false);
  return (
    <Link
      href={href}
      className="creator-btn"
      aria-label={hoverLabel}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
    >
      {hover ? (
        <span className="w-full text-center">{hoverLabel}</span>
      ) : (
        <FlipWords words={words} className="block w-full px-0 text-center text-current" />
      )}
    </Link>
  );
}
