"use client";

import Link from "next/link";
import { Logo } from "@/components/logo";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { useT } from "@/components/language-provider";

type Localized = { en: string; ro: string };

const FOOTER_GROUPS: {
  title: Localized;
  links: { label: Localized; href: string }[];
}[] = [
  {
    title: { en: "Play", ro: "Joacă" },
    links: [
      {
        label: { en: "How it plays", ro: "Cum se joacă" },
        href: "/#how-it-plays",
      },
      { label: { en: "Games", ro: "Jocuri" }, href: "/games" },
      {
        label: { en: "Competitions", ro: "Competiții" },
        href: "/competitions",
      },
      {
        label: { en: "Leaderboards", ro: "Clasamente" },
        href: "/leaderboards",
      },
      {
        label: { en: "City guide", ro: "Ghidul orașului" },
        href: "/city-guide",
      },
    ],
  },
  {
    title: { en: "Create", ro: "Creează" },
    links: [
      {
        label: { en: "Become a creator", ro: "Devino creator" },
        href: "/onboarding/role",
      },
      {
        label: { en: "Merchant Portal", ro: "Portal comercianți" },
        href: "/merchant",
      },
    ],
  },
  {
    title: { en: "Company", ro: "Companie" },
    links: [
      { label: { en: "About", ro: "Despre noi" }, href: "/about" },
      { label: { en: "Safety", ro: "Siguranță" }, href: "/safety" },
      { label: { en: "Legal", ro: "Juridic" }, href: "/legal" },
    ],
  },
];

export function SiteFooter() {
  const t = useT();
  return (
    <footer className="border-t border-border/60 bg-background">
      <div className="mx-auto grid max-w-[1280px] gap-10 px-6 py-16 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo className="h-9" />
          <p className="max-w-xs text-sm text-[#5b4a24] dark:text-muted-foreground">
            {t({
              en: "Veil turns a city into a story you walk through. Solve clues at real places and pull back the veil.",
              ro: "Veil transformă orașul într-o poveste prin care te plimbi. Rezolvă indicii în locuri reale și dă la o parte vălul.",
            })}
          </p>
        </div>
        {FOOTER_GROUPS.map((group) => (
          <div key={group.title.en}>
            <h3 className="font-[family-name:var(--font-grotesk)] text-sm font-medium text-foreground">
              {t(group.title)}
            </h3>
            <ul className="mt-4 space-y-2 text-sm text-[#8b8b8b] dark:text-muted-foreground">
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="transition-colors hover:text-foreground dark:hover:text-primary"
                  >
                    {t(link.label)}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border/60">
        <div className="mx-auto flex max-w-[1280px] flex-col items-center justify-between gap-4 px-6 py-6 text-sm text-muted-foreground sm:flex-row">
          <p>
            © {new Date().getFullYear()} Veil.{" "}
            {t({ en: "Reveal the city.", ro: "Dezvăluie orașul." })}
          </p>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <LanguageToggle />
          </div>
        </div>
      </div>
    </footer>
  );
}
