"use client";

import * as React from "react";

export type Lang = "en" | "ro";

type LanguageContextValue = {
  lang: Lang;
  setLang: (lang: Lang) => void;
};

const LanguageContext = React.createContext<LanguageContextValue | null>(null);

const STORAGE_KEY = "veil.lang";

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = React.useState<Lang>("en");

  React.useEffect(() => {
    const stored = window.localStorage.getItem(STORAGE_KEY) as Lang | null;
    if (stored === "en" || stored === "ro") setLangState(stored);
  }, []);

  const setLang = React.useCallback((next: Lang) => {
    setLangState(next);
    window.localStorage.setItem(STORAGE_KEY, next);
    document.documentElement.lang = next;
  }, []);

  const value = React.useMemo(() => ({ lang, setLang }), [lang, setLang]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

/** Read/write the active UI language. Falls back to "en" when no provider is mounted. */
export function useLanguage(): LanguageContextValue {
  const ctx = React.useContext(LanguageContext);
  if (ctx) return ctx;
  return { lang: "en", setLang: () => {} };
}

/** Pick a string for the active language from an { en, ro } record. */
export function useT() {
  const { lang } = useLanguage();
  return React.useCallback((value: { en: string; ro: string }) => value[lang], [lang]);
}
