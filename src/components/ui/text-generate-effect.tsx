"use client";

import { type ElementType } from "react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export type GenerateLine = {
  text: string;
  className?: string;
  /**
   * Extra seconds added on top of `delay` for this line's first word, letting a
   * line start on its own beat. When omitted, the line continues the running
   * word-by-word stagger from the previous lines.
   */
  delay?: number;
};

/**
 * Text Generate Effect (after Aceternity UI: ui.aceternity.com/components/text-generate-effect).
 * Words fade + de-blur in sequence as they mount.
 *
 * Declarative motion (initial/animate) is used rather than imperative useAnimate so
 * that React re-renders (language switch, reduced-motion resolving) never reset the
 * animated opacity/filter back to their hidden values.
 *
 * Extensions over the original:
 *  - `lines` renders each line as its own non-wrapping block with an optional
 *    per-line className; `words` keeps the original single-string API.
 *  - `as` sets the wrapper element (e.g. "h1").
 *  - `delay` offsets the start (lets the intro overlay clear first).
 *  - honours prefers-reduced-motion (renders the text statically).
 */
export function TextGenerateEffect({
  words,
  lines,
  className,
  filter = true,
  duration = 0.6,
  staggerEach = 0.12,
  delay = 0,
  as,
}: {
  words?: string;
  lines?: GenerateLine[];
  className?: string;
  filter?: boolean;
  duration?: number;
  staggerEach?: number;
  delay?: number;
  as?: ElementType;
}) {
  const reduced = useReducedMotion();
  const segments: GenerateLine[] = lines ?? [{ text: words ?? "" }];
  const multiline = segments.length > 1;
  const Tag = (as ?? "div") as ElementType;

  let wordCounter = 0;

  return (
    <Tag className={className}>
      {segments.map((line, li) => {
        const wordsArray = line.text.split(" ");
        // A line with an explicit delay starts on its own beat; otherwise it
        // chains from the running word count so lines flow together.
        const lineBase = line.delay != null ? delay + line.delay : delay + wordCounter * staggerEach;
        const node = (
          <span key={li} className={cn(multiline && "block whitespace-nowrap", line.className)}>
            {wordsArray.map((word, wi) => (
              <motion.span
                key={`${li}-${wi}`}
                initial={reduced ? false : { opacity: 0, filter: filter ? "blur(10px)" : "blur(0px)" }}
                animate={{ opacity: 1, filter: "blur(0px)" }}
                transition={{ duration, delay: lineBase + wi * staggerEach, ease: "easeOut" }}
              >
                {word}
                {wi < wordsArray.length - 1 ? " " : ""}
              </motion.span>
            ))}
          </span>
        );
        wordCounter += wordsArray.length;
        return node;
      })}
    </Tag>
  );
}
