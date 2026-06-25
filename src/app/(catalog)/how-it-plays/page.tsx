import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/marketing/placeholder-page";

export const metadata: Metadata = {
  title: "How it plays — Veil",
  description: "Pick a game, walk to real places, solve clues, reveal the city.",
};

export default function HowItPlaysPage() {
  return (
    <PlaceholderPage
      eyebrow={{ en: "Get started in minutes", ro: "Începe în câteva minute" }}
      title={{ en: "How it plays", ro: "Cum se joacă" }}
      subtitle={{
        en: "Pick a game, walk to real places, solve the clues, and reveal the city.",
        ro: "Alege un joc, mergi în locuri reale, rezolvă indiciile și dezvăluie orașul.",
      }}
    />
  );
}
