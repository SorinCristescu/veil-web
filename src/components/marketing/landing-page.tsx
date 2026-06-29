"use client";

import { useReveals } from "@/components/marketing/effects";
import { HeroSection } from "@/components/marketing/sections/hero";
import { JourneySection } from "@/components/marketing/sections/journey";
import { WorldMapSection } from "@/components/marketing/sections/world-map";
import { GamesParallaxSection } from "@/components/marketing/sections/games-parallax";
import { FeaturesSection } from "@/components/marketing/sections/features";
import type { GameCard } from "@/lib/catalog";
import { CreatorSection } from "@/components/marketing/sections/creator";
import { CompetitionsSection } from "@/components/marketing/sections/competitions";
import { ProofSection } from "@/components/marketing/sections/proof";
import { FaqSection } from "@/components/marketing/sections/faq";

export function LandingPage({ games }: { games: GameCard[] }) {
  useReveals();
  return (
    <>
      <HeroSection />
      <JourneySection />
      <WorldMapSection />
      <GamesParallaxSection games={games} />
      <FeaturesSection />
      <CreatorSection />
      <CompetitionsSection />
      <ProofSection />
      <FaqSection />
    </>
  );
}
