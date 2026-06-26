"use client";

/**
 * PhaseToolbar — the Creation Workspace phase switcher (Setup · Build · Polish · Ship).
 * Adapted from the kokonutui "toolbar" (MIT, @dorianbaffier, kokonutui.com): the
 * expand-on-select motion is kept; styling uses Veil `primary` tokens and the
 * component is controlled (value/onValueChange) with optional per-phase progress.
 */

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PhaseToolbarItem {
  id: string;
  title: string;
  icon: LucideIcon;
  /** Optional progress badge shown in the expanded label, e.g. "2/3". */
  progress?: string;
}

const buttonVariants = {
  initial: { gap: 0, paddingLeft: ".5rem", paddingRight: ".5rem" },
  animate: (isSelected: boolean) => ({
    gap: isSelected ? ".5rem" : 0,
    paddingLeft: isSelected ? "1rem" : ".5rem",
    paddingRight: isSelected ? "1rem" : ".5rem",
  }),
};

const spanVariants = {
  initial: { width: 0, opacity: 0 },
  animate: { width: "auto", opacity: 1 },
  exit: { width: 0, opacity: 0 },
};

const transition = { type: "spring", bounce: 0, duration: 0.4 };

export function PhaseToolbar({
  items,
  value,
  onValueChange,
  className,
}: {
  items: PhaseToolbarItem[];
  value: string;
  onValueChange: (id: string) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      aria-label="Creation phases"
      className={cn(
        "inline-flex items-center gap-1.5 rounded-xl border border-border bg-card p-1.5",
        className,
      )}
    >
      {items.map((item) => {
        const isSelected = value === item.id;
        const Icon = item.icon;
        return (
          <motion.button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={isSelected}
            aria-label={item.title}
            custom={isSelected}
            initial={false}
            animate="animate"
            variants={buttonVariants as never}
            transition={transition as never}
            onClick={() => onValueChange(item.id)}
            className={cn(
              "relative flex items-center rounded-lg py-2 text-sm font-medium transition-colors duration-300",
              isSelected
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Icon size={16} className="shrink-0" />
            <AnimatePresence initial={false}>
              {isSelected ? (
                <motion.span
                  variants={spanVariants as never}
                  initial="initial"
                  animate="animate"
                  exit="exit"
                  transition={transition as never}
                  className="overflow-hidden whitespace-nowrap"
                >
                  {item.title}
                  {item.progress ? <span className="ml-1.5 opacity-70">{item.progress}</span> : null}
                </motion.span>
              ) : null}
            </AnimatePresence>
          </motion.button>
        );
      })}
    </div>
  );
}
