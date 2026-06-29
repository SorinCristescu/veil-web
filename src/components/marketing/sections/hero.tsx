"use client";

import * as React from "react";
import { motion, useReducedMotion } from "motion/react";
import { useT } from "@/components/language-provider";
import { StoreBadges } from "@/components/marketing/store-badges";
import { TextGenerateEffect } from "@/components/ui/text-generate-effect";
import { IntroReveal } from "@/components/marketing/intro-reveal";
import { BecomeCreatorButton } from "@/components/marketing/become-creator-button";
import { HeroMap } from "@/components/marketing/hero-map";
import { INTRO, heroDelay } from "@/components/marketing/intro";

export function HeroSection() {
  const t = useT();
  const reduced = useReducedMotion();
  const [hideCue, setHideCue] = React.useState(false);

  React.useEffect(() => {
    const onScroll = () =>
      setHideCue(window.scrollY > window.innerHeight * 0.55);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <section className="hero" id="top">
      <HeroMap />
      <div className="wrap">
        {/* DOM order keeps the eyebrow above the heading; delays make the heading
            animate first, then the rest of the hero staggers in after it. */}
        <IntroReveal as="p" className="eyebrow" delay={heroDelay(0)}>
          {t({
            en: "Outdoor AR adventure games",
            ro: "Jocuri de aventura AR în aer liber",
          })}
        </IntroReveal>
        <TextGenerateEffect
          as="h1"
          delay={INTRO.heading}
          staggerEach={INTRO.headingStagger}
          lines={[
            { text: t({ en: "The city is hiding", ro: "Orașul ascunde" }) },
            { text: t({ en: "something.", ro: "ceva." }) },
            {
              text: t({ en: "Reveal it.", ro: "Dezvăluie-l." }),
              className: "hero-accent",
              // Lands ~1s after the heading settles, on its own beat.
              delay: INTRO.reveal - INTRO.heading,
            },
          ]}
        />
        <IntroReveal as="p" className="hero-sub" delay={heroDelay(1)}>
          {t({
            en: "Follow the clues to real places across the city — a courtyard, a façade, a forgotten gate —",
            ro: "Urmărește indiciile către locuri reale din oraș — o curte, o fațadă, o poartă uitată —",
          })}
          <br />
          {t({
            en: "then lift the veil on the history standing right in front of you.",
            ro: "apoi ridică vălul de peste istoria din fața ta.",
          })}
          <br />
          {t({
            en: "Timed. Competitive. True.",
            ro: "Cronometrat. Competitiv. Adevărat.",
          })}
        </IntroReveal>
        <IntroReveal as="div" className="hero-cta" delay={heroDelay(3)}>
          <StoreBadges />
          <BecomeCreatorButton
            href="/studio"
            hoverLabel={t({ en: "Become a creator", ro: "Devino creator" })}
            words={[
              t({ en: "Are you creative?", ro: "Ești creativ?" }),
              t({ en: "Want to earn money?", ro: "Vrei să câștigi bani?" }),
              t({ en: "Become a creator", ro: "Devino creator" }),
            ]}
          />
        </IntroReveal>
      </div>
      <motion.div
        className="scroll-cue"
        initial={reduced ? false : { opacity: 0 }}
        animate={{ opacity: hideCue ? 0 : 1 }}
        transition={{
          duration: 0.4,
          delay: hideCue || reduced ? 0 : heroDelay(4),
        }}
        aria-hidden
      >
        <span>{t({ en: "Scroll to descend", ro: "Scroleaza" })}</span>
        <span className="bar" />
      </motion.div>
    </section>
  );
}
