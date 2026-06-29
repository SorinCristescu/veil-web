import { SiteHeader } from "@/components/marketing/site-header";
import { SiteFooter } from "@/components/marketing/site-footer";
import { LandingPage } from "@/components/marketing/landing-page";
import { FinalCtaSection } from "@/components/marketing/sections/final-cta";
import { HeroMap } from "@/components/marketing/hero-map";
import { SeamIntro } from "@/components/marketing/seam-intro";
import { INTRO } from "@/components/marketing/intro";
import { listPublishedGames } from "@/server/catalog/read";
import "@/components/marketing/landing.css";

export default async function Home() {
  const games = await listPublishedGames();
  return (
    <>
      <SeamIntro />
      <SiteHeader introDelay={INTRO.header} />
      <div className="veil-landing">
        <LandingPage games={games} />
      </div>
      {/* Page end: the same decorative city-map backdrop used in the hero sits
          behind both the final CTA and the footer, bookending the page. */}
      <div className="veil-landing veil-end">
        <HeroMap />
        <FinalCtaSection />
        <SiteFooter />
      </div>
    </>
  );
}
