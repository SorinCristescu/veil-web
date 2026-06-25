"use client";

import { type ReactNode, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Plus } from "lucide-react";
import { Logo } from "@/components/logo";
import { useT } from "@/components/language-provider";

type Localized = { en: string; ro: string };

// Friendly "Back to …" labels per route, used to name the previous page when the
// referrer is one of ours. (Full phrases, since RO grammar varies by page.)
const BACK_LABELS: Record<string, Localized> = {
  "/": { en: "Back home", ro: "Înapoi acasă" },
  "/games": { en: "Back to Games", ro: "Înapoi la Jocuri" },
  "/competitions": { en: "Back to Competitions", ro: "Înapoi la Competiții" },
  "/leaderboards": { en: "Back to Leaderboards", ro: "Înapoi la Clasamente" },
  "/city-guide": { en: "Back to City guide", ro: "Înapoi la Ghidul orașului" },
  "/how-it-plays": { en: "Back to How it plays", ro: "Înapoi la Cum se joacă" },
  "/merchant": { en: "Back to Merchant Portal", ro: "Înapoi la Portal comercianți" },
  "/studio": { en: "Back to Creator Studio", ro: "Înapoi la Studio creator" },
  "/account": { en: "Back to Dashboard", ro: "Înapoi la Panou" },
  "/cities": { en: "Back to Cities", ro: "Înapoi la Orașe" },
};

/**
 * Veil-branded adaptation of Aceternity's "Simple Login With Grid Lines".
 * A centred card framed by faint grid lines and "+" corner markers, with the
 * Veil wordmark inside the card and a "back to home" link at the page top.
 * The sign-in form is passed in as `children`.
 */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const t = useT();
  const router = useRouter();
  const [back, setBack] = useState<Localized>({ en: "Back", ro: "Înapoi" });

  // Name the previous page from the (same-origin) referrer once mounted.
  useEffect(() => {
    if (!document.referrer) return;
    try {
      const url = new URL(document.referrer);
      if (url.origin !== window.location.origin) return;
      const label = BACK_LABELS[url.pathname];
      if (label) setBack(label);
    } catch {
      /* ignore malformed referrer */
    }
  }, []);

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-background px-4 py-24">
      {/* Back to the previous page — top-left of the page. */}
      <button
        type="button"
        onClick={() => router.back()}
        className="absolute left-6 top-6 z-20 inline-flex items-center gap-2 font-[family-name:var(--font-grotesk)] text-sm text-muted-foreground transition-colors hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        {t(back)}
      </button>

      <div className="relative z-10 w-full max-w-md">
        <div className="relative rounded-2xl border border-border bg-background p-8 shadow-2xl sm:p-10">
          {/* "+" markers at the four corners of the card. */}
          {[
            "-left-3 -top-3",
            "-right-3 -top-3",
            "-left-3 -bottom-3",
            "-right-3 -bottom-3",
          ].map((pos) => (
            <Plus key={pos} aria-hidden className={`absolute ${pos} size-6 text-muted-foreground/40`} strokeWidth={1} />
          ))}

          <div className="mb-8 flex flex-col items-center text-center">
            <Logo className="h-16" priority />
            <h1 className="mt-6 font-[family-name:var(--font-serif)] text-2xl text-heading">{title}</h1>
            <p className="mt-2 font-[family-name:var(--font-grotesk)] text-sm text-muted-foreground">{subtitle}</p>
          </div>

          {children}
        </div>

        {footer ? (
          <p className="mt-6 text-center font-[family-name:var(--font-grotesk)] text-sm text-muted-foreground">{footer}</p>
        ) : null}
      </div>
    </main>
  );
}

/** Aceternity's signature animated underline-glow on hover. */
export function BottomGradient() {
  return (
    <>
      <span className="absolute inset-x-0 -bottom-px block h-px w-full bg-gradient-to-r from-transparent via-primary to-transparent opacity-0 transition duration-500 group-hover/btn:opacity-100" />
      <span className="absolute inset-x-10 -bottom-px mx-auto block h-px w-1/2 bg-gradient-to-r from-transparent via-primary to-transparent blur-sm opacity-0 transition duration-500 group-hover/btn:opacity-100" />
    </>
  );
}

/** Vertically stacked label + input, matching the Aceternity block. */
export function LabelInputContainer({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`flex w-full flex-col gap-2 ${className ?? ""}`}>{children}</div>;
}
