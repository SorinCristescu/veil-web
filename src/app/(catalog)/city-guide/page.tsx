import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/marketing/placeholder-page";

export const metadata: Metadata = {
  title: "City guide — Veil",
  description: "Tips, neighbourhoods and the best places to start playing.",
};

export default function CityGuidePage() {
  return (
    <PlaceholderPage
      eyebrow={{ en: "Plan your first walk", ro: "Planifică-ți prima tură" }}
      title={{ en: "City guide", ro: "Ghidul orașului" }}
      subtitle={{
        en: "Tips, neighbourhoods and the best places to start playing.",
        ro: "Sfaturi, cartiere și cele mai bune locuri pentru a începe.",
      }}
    />
  );
}
