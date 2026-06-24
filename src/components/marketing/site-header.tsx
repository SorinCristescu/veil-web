"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu } from "lucide-react";
import { SignedIn, SignedOut } from "@clerk/nextjs";
import { Logo } from "@/components/logo";
import { LanguageToggle } from "@/components/language-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { label: "Cities", href: "/cities" },
  { label: "Games", href: "/games" },
  { label: "How it plays", href: "/#how-it-plays" },
  { label: "Create", href: "/studio" },
  { label: "Competitions", href: "/competitions" },
];

// Bordered, link-styled control. `border-current` keeps the border the same
// colour as the label (muted by default, primary on hover).
const signInClass =
  "hidden items-center rounded-md border border-current px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary sm:inline-flex";

export function SiteHeader({ introDelay }: { introDelay?: number }) {
  const pathname = usePathname();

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
      className={cn("fixed inset-x-0 top-0 z-50 bg-background/80 backdrop-blur-md", introDelay != null && "header-intro")}
      style={introDelay != null ? ({ "--header-delay": `${introDelay}s` } as CSSProperties) : undefined}
    >
      <div className="mx-auto flex h-[4.8rem] max-w-[1280px] items-center justify-between gap-4 px-6">
        <Link href="/" className="flex items-center gap-2" aria-label="Veil home">
          <Logo className="h-[2.7rem]" priority />
        </Link>

        <div className="flex items-center gap-6">
          <nav className="hidden items-center gap-8 font-[family-name:var(--font-grotesk)] text-sm md:flex">
            {NAV_LINKS.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={cn("transition-colors hover:text-primary", isActive(link.href) ? "text-primary" : "text-muted-foreground")}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <SignedOut>
              <Link href="/sign-in" className={cn(signInClass, "font-[family-name:var(--font-grotesk)]")}>
                Sign in
              </Link>
            </SignedOut>
            <SignedIn>
              <Link href="/account" className={cn(signInClass, "font-[family-name:var(--font-grotesk)]")}>
                Dashboard
              </Link>
            </SignedIn>

            <Sheet>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open menu">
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
                        "rounded-md px-3 py-2 text-sm transition-colors hover:text-primary",
                        isActive(link.href) ? "text-primary" : "text-foreground",
                      )}
                    >
                      {link.label}
                    </Link>
                  ))}
                </nav>
                <div className="mt-6 flex items-center justify-between px-7">
                  <LanguageToggle />
                  <SignedOut>
                    <Link
                      href="/sign-in"
                      className="rounded-md border border-current px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
                    >
                      Sign in
                    </Link>
                  </SignedOut>
                  <SignedIn>
                    <Link
                      href="/account"
                      className="rounded-md border border-current px-4 py-2 text-sm font-medium text-muted-foreground transition-colors hover:text-primary"
                    >
                      Dashboard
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
