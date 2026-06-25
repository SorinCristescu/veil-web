import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/marketing/placeholder-page";

export const metadata: Metadata = {
  title: "Competitions — Veil",
  description: "Timed challenges and weekend events across the city.",
};

export default function CompetitionsPage() {
  return (
    <PlaceholderPage
      eyebrow={{ en: "Timed events and challenges", ro: "Evenimente și provocări cronometrate" }}
      title={{ en: "Competitions", ro: "Competiții" }}
      subtitle={{
        en: "Timed challenges and weekend events across the city.",
        ro: "Provocări cronometrate și evenimente de weekend în oraș.",
      }}
    />
  );
}
