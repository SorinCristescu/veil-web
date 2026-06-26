"use client";

import { useState } from "react";
import { useAuth, useUser } from "@clerk/nextjs";
import { PencilRuler, Store, MapPin, type LucideIcon } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useT } from "@/components/language-provider";
import { completeOnboarding } from "@/server/auth/roles-actions";
import type { Role } from "@/server/auth/sync";

type Localized = { en: string; ro: string };
type Option = { role: Exclude<Role, "player" | "admin">; icon: LucideIcon; title: Localized; desc: Localized };

const OPTIONS: Option[] = [
  {
    role: "creator",
    icon: PencilRuler,
    title: { en: "Creator", ro: "Creator" },
    desc: {
      en: "Build city mysteries on the map and earn when players walk your routes.",
      ro: "Construiește mistere urbane pe hartă și câștigi când jucătorii îți parcurg traseele.",
    },
  },
  {
    role: "merchant",
    icon: Store,
    title: { en: "Merchant", ro: "Comerciant" },
    desc: {
      en: "Attach offers from your venue to nearby games and bring players to your door.",
      ro: "Atașează oferte de la localul tău jocurilor din apropiere și aduci jucători la ușă.",
    },
  },
];

export default function OnboardingPage() {
  const t = useT();
  const { user, isLoaded } = useUser();
  const { getToken } = useAuth();
  const [selected, setSelected] = useState<Record<Option["role"], boolean>>({
    creator: false,
    merchant: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  const toggle = (role: Option["role"]) =>
    setSelected((s) => ({ ...s, [role]: !s[role] }));

  async function onContinue() {
    setBusy(true);
    setError(false);
    try {
      const extras = OPTIONS.filter((o) => selected[o.role]).map((o) => o.role) as Role[];
      await completeOnboarding(extras);
      // Mint a fresh session token so the new `onboarded`/`roles` claim is in the
      // cookie the middleware reads — otherwise navigating bounces straight back
      // here. `user.reload()` alone refreshes the user, not the session JWT.
      await user?.reload();
      await getToken({ skipCache: true });
      const dest = selected.creator ? "/studio" : selected.merchant ? "/merchant" : "/account";
      // Hard navigation guarantees the request carries the refreshed cookie.
      window.location.assign(dest);
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-background px-4 py-24">
      <div className="relative z-10 w-full max-w-md">
        <div className="relative rounded-2xl border border-border bg-background p-8 shadow-2xl sm:p-10">
          <div className="mb-8 flex flex-col items-center text-center">
            <Logo className="h-16" priority />
            <h1 className="mt-6 font-[family-name:var(--font-serif)] text-2xl text-heading">
              {t({ en: "Welcome to Veil", ro: "Bun venit pe Veil" })}
            </h1>
            <p className="mt-2 font-[family-name:var(--font-grotesk)] text-sm text-muted-foreground">
              {t({
                en: "Choose how you'll take part. You can add more later.",
                ro: "Alege cum vrei să participi. Poți adăuga mai multe oricând.",
              })}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            {/* Player — always on, not toggleable. */}
            <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-4">
              <MapPin className="size-5 shrink-0 text-primary" />
              <div className="min-w-0 flex-1">
                <div className="font-[family-name:var(--font-grotesk)] text-sm font-medium text-foreground">
                  {t({ en: "Player", ro: "Jucător" })}
                </div>
                <div className="text-xs text-muted-foreground">
                  {t({ en: "Play city mysteries near you. Always on.", ro: "Joacă mistere urbane din apropiere. Mereu activ." })}
                </div>
              </div>
              <Switch checked disabled aria-readonly />
            </div>

            {OPTIONS.map((o) => {
              const Icon = o.icon;
              const checked = selected[o.role];
              return (
                <div
                  key={o.role}
                  role="button"
                  tabIndex={0}
                  aria-pressed={checked}
                  aria-label={t(o.title)}
                  onClick={() => toggle(o.role)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggle(o.role);
                    }
                  }}
                  className="flex cursor-pointer items-center gap-3 rounded-xl border border-border bg-background p-4 text-left transition-colors hover:border-primary/50 focus-visible:border-primary focus-visible:outline-none"
                >
                  <Icon className="size-5 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <div className="font-[family-name:var(--font-grotesk)] text-sm font-medium text-foreground">
                      {t(o.title)}
                    </div>
                    <div className="text-xs text-muted-foreground">{t(o.desc)}</div>
                  </div>
                  {/* Presentational: the row click drives the toggle. */}
                  <Switch checked={checked} tabIndex={-1} className="pointer-events-none" />
                </div>
              );
            })}
          </div>

          {error ? (
            <p className="mt-4 text-center text-xs text-destructive">
              {t({ en: "Something went wrong. Please try again.", ro: "Ceva n-a mers. Încearcă din nou." })}
            </p>
          ) : null}

          <Button className="mt-6 w-full" onClick={onContinue} disabled={busy || !isLoaded}>
            {busy
              ? t({ en: "Setting up…", ro: "Se configurează…" })
              : t({ en: "Continue", ro: "Continuă" })}
          </Button>
        </div>
      </div>
    </main>
  );
}
