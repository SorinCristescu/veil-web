"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { SignedIn, SignedOut } from "@clerk/nextjs";
import { Logo } from "@/components/logo";
import { LanguageToggle } from "@/components/language-toggle";
import { useT } from "@/components/language-provider";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { label: { en: "How it plays", ro: "Cum se joacă" }, href: "/how-it-plays" },
  { label: { en: "Games", ro: "Jocuri" }, href: "/games" },
  { label: { en: "Competitions", ro: "Competiții" }, href: "/competitions" },
  { label: { en: "Leaderboards", ro: "Clasamente" }, href: "/leaderboards" },
  { label: { en: "City guide", ro: "Ghidul orașului" }, href: "/city-guide" },
  {
    label: { en: "Merchant Portal", ro: "Portal comercianți" },
    href: "/merchant",
  },
  { label: { en: "Become creator", ro: "Devino creator" }, href: "/studio" },
];

// Sign in is the primary CTA: a filled pill in the theme's brand colour
// (onyx in light, relic-gold in dark) with contrasting foreground text.
const signInClass =
  "hidden items-center rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:-translate-y-0.5 hover:bg-primary/90 hover:shadow-[0_0_28px_-6px_var(--primary)] sm:inline-flex";

// Dashboard (signed-in) stays a quieter bordered control. `border-current`
// keeps the border the same colour as the label (muted by default, primary on
// hover). Light theme uses a neutral gray (the default `--muted-foreground` is
// a lavender slate that reads purple on the gold bg); dark keeps the muted token.
const dashboardClass =
  "hidden items-center rounded-full border border-current px-4 py-2 text-sm font-medium text-[#8b8b8b] transition-colors hover:text-primary dark:hover:text-primary sm:inline-flex dark:text-muted-foreground";

export function SiteHeader({ introDelay }: { introDelay?: number }) {
  const pathname = usePathname();
  const t = useT();

  // A route link is active when the current path matches its (hash-stripped) path.
  // Pure in-page anchors (path "/") are not treated as active here.
  const isActive = (href: string) => {
    const path = href.split("#")[0];
    if (!path || path === "/") return false;
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  // CSS-driven intro (delay passed via a custom property); disabled under
  // reduced-motion in CSS. Kept off the Clerk-wrapping subtree to avoid
  // hydration churn.
  return (
    <header
      className={cn(
        "fixed inset-x-0 top-0 z-50 bg-background/80 backdrop-blur-md",
        introDelay != null && "header-intro",
      )}
      style={
        introDelay != null
          ? ({ "--header-delay": `${introDelay}s` } as CSSProperties)
          : undefined
      }
    >
      <div className="mx-auto flex h-[4.8rem] max-w-[1280px] items-center justify-between gap-4 px-6">
        <Link
          href="/"
          className="flex items-center gap-2"
          aria-label="Veil home"
        >
          <Logo className="h-[2.7rem]" priority />
        </Link>

        <div className="flex items-center gap-6">
          <nav className="hidden items-center gap-8 font-[family-name:var(--font-grotesk)] text-sm md:flex">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={cn(
                  "transition-colors hover:text-primary dark:hover:text-primary",
                  isActive(link.href)
                    ? "text-primary"
                    : "text-[#8b8b8b] dark:text-muted-foreground",
                )}
              >
                {t(link.label)}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <SignedOut>
              <Link
                href="/sign-in"
                className={cn(
                  signInClass,
                  "font-[family-name:var(--font-grotesk)]",
                )}
              >
                {t({ en: "Sign in", ro: "Conectare" })}
              </Link>
            </SignedOut>
            <SignedIn>
              <Link
                href="/account"
                className={cn(
                  dashboardClass,
                  "font-[family-name:var(--font-grotesk)]",
                )}
              >
                {t({ en: "Dashboard", ro: "Panou" })}
              </Link>
            </SignedIn>

            <Sheet>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="md:hidden"
                  aria-label="Open menu"
                >
                  <Menu className="size-5" />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-72">
                <SheetHeader>
                  <SheetTitle>
                    <Logo className="h-8" />
                  </SheetTitle>
                </SheetHeader>
                <nav className="mt-4 flex flex-col gap-1 px-4 font-[family-name:var(--font-grotesk)]">
                  {NAV_LINKS.map((link) => (
                    <Link
                      key={link.href}
                      href={link.href}
                      aria-current={isActive(link.href) ? "page" : undefined}
                      className={cn(
                        "rounded-full px-3 py-2 text-sm transition-colors hover:text-primary dark:hover:text-primary",
                        isActive(link.href)
                          ? "text-primary"
                          : "text-[#8b8b8b] dark:text-foreground",
                      )}
                    >
                      {t(link.label)}
                    </Link>
                  ))}
                </nav>
                <div className="mt-6 flex items-center justify-between px-7">
                  <LanguageToggle />
                  <SignedOut>
                    <Link
                      href="/sign-in"
                      className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-all hover:-translate-y-0.5 hover:bg-primary/90 hover:shadow-[0_0_28px_-6px_var(--primary)]"
                    >
                      {t({ en: "Sign in", ro: "Conectare" })}
                    </Link>
                  </SignedOut>
                  <SignedIn>
                    <Link
                      href="/account"
                      className="rounded-full border border-current px-4 py-2 text-sm font-medium text-[#8b8b8b] transition-colors hover:text-primary dark:hover:text-primary dark:text-muted-foreground"
                    >
                      {t({ en: "Dashboard", ro: "Panou" })}
                    </Link>
                  </SignedIn>
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>
    </header>
  );
}
