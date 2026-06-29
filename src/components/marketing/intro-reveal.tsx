"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";

const TAGS = { p: motion.p, div: motion.div, span: motion.span } as const;

/**
 * Fade/de-blur/rise reveal used for the hero's post-heading stagger.
 * Declarative motion so re-renders never reset it; static under reduced motion.
 */
export function IntroReveal({
  as = "div",
  delay = 0,
  className,
  children,
}: {
  as?: keyof typeof TAGS;
  delay?: number;
  className?: string;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  const Cmp = TAGS[as];
  return (
    <Cmp
      className={className}
      initial={reduced ? false : { opacity: 0, y: 18, filter: "blur(6px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.6, delay, ease: "easeOut" }}
    >
      {children}
    </Cmp>
  );
}
