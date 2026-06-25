import type { Metadata } from "next";
import { PlaceholderPage } from "@/components/marketing/placeholder-page";

export const metadata: Metadata = {
  title: "Leaderboards — Veil",
  description: "See who's topping the city — fastest solves and highest scores.",
};

export default function LeaderboardsPage() {
  return (
    <PlaceholderPage
      eyebrow={{ en: "See where you rank", ro: "Vezi pe ce loc te afli" }}
      title={{ en: "Leaderboards", ro: "Clasamente" }}
      subtitle={{
        en: "See who's topping the city — fastest solves and highest scores.",
        ro: "Vezi cine conduce în oraș — cele mai rapide rezolvări și cele mai mari scoruri.",
      }}
    />
  );
}
