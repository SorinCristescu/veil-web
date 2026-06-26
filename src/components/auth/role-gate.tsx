"use client";

import { type ReactNode, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth, useUser } from "@clerk/nextjs";
import { PencilRuler, Store, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/components/language-provider";
import { addRole } from "@/server/auth/roles-actions";
import type { Role } from "@/server/auth/sync";

type Localized = { en: string; ro: string };
type Grantable = Extract<Role, "creator" | "merchant">;

const COPY: Record<Grantable, { icon: LucideIcon; title: Localized; body: Localized; cta: Localized }> = {
  creator: {
    icon: PencilRuler,
    title: { en: "You're not a creator yet", ro: "Încă nu ești creator" },
    body: {
      en: "Become a creator to build city mysteries on the map and earn when players walk your routes.",
      ro: "Devino creator ca să construiești mistere urbane pe hartă și să câștigi când jucătorii îți parcurg traseele.",
    },
    cta: { en: "Become a creator", ro: "Devino creator" },
  },
  merchant: {
    icon: Store,
    title: { en: "Open the Merchant Portal", ro: "Deschide Portalul comercianți" },
    body: {
      en: "Enable the merchant role to attach offers from your venue to nearby games.",
      ro: "Activează rolul de comerciant ca să atașezi oferte de la localul tău jocurilor din apropiere.",
    },
    cta: { en: "Enable merchant", ro: "Activează comerciant" },
  },
};

/**
 * Gates a dashboard behind a role. When `hasAccess` is true the children render
 * directly. Otherwise an inline "enable this role" CTA is shown; enabling adds
 * the role (Clerk + DB), refreshes the session token, then reveals the children
 * optimistically (without waiting on a full reload).
 */
export function RoleGate({
  role,
  hasAccess,
  children,
}: {
  role: Grantable;
  hasAccess: boolean;
  children: ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const { user } = useUser();
  const { getToken } = useAuth();
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  if (hasAccess || enabled) return <>{children}</>;

  const copy = COPY[role];
  const Icon = copy.icon;

  async function onEnable() {
    setBusy(true);
    setError(false);
    try {
      await addRole(role);
      // Refresh the session token so subsequent server renders see the new role.
      await user?.reload();
      await getToken({ skipCache: true });
      setEnabled(true);
      router.refresh();
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center shadow-sm sm:p-10">
        <div className="mx-auto mb-5 flex size-12 items-center justify-center rounded-full bg-primary/10">
          <Icon className="size-6 text-primary" />
        </div>
        <h1 className="font-[family-name:var(--font-serif)] text-2xl text-heading">{t(copy.title)}</h1>
        <p className="mx-auto mt-3 max-w-sm font-[family-name:var(--font-grotesk)] text-sm text-muted-foreground">
          {t(copy.body)}
        </p>

        {error ? (
          <p className="mt-4 text-xs text-destructive">
            {t({ en: "Something went wrong. Please try again.", ro: "Ceva n-a mers. Încearcă din nou." })}
          </p>
        ) : null}

        <Button className="mt-6 w-full" onClick={onEnable} disabled={busy}>
          {busy ? t({ en: "Enabling…", ro: "Se activează…" }) : t(copy.cta)}
        </Button>
      </div>
    </div>
  );
}
