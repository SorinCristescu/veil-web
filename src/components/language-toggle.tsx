"use client";

import { useLanguage, type Lang } from "@/components/language-provider";
import { cn } from "@/lib/utils";

const LANGS: Lang[] = ["en", "ro"];

export function LanguageToggle({ className }: { className?: string }) {
  const { lang, setLang } = useLanguage();

  return (
    <div
      role="group"
      aria-label="Language"
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full border border-muted-foreground p-0.5 font-[family-name:var(--font-grotesk)] text-xs",
        className,
      )}
    >
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          className={cn(
            "grid size-7 place-items-center rounded-full uppercase tracking-wide transition-colors",
            lang === code
              ? "bg-primary text-primary-foreground"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {code}
        </button>
      ))}
    </div>
  );
}
