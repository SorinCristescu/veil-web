"use client";

import { useT } from "@/components/language-provider";

type Localized = { en: string; ro: string };

/**
 * Simple bilingual content page shell, reusing the catalog `.cat-head` styling
 * (centered title + subtitle) inside the page `.wrap` container. Used for the
 * lighter marketing/content routes until they get full content.
 */
export function PlaceholderPage({
  eyebrow,
  title,
  subtitle,
}: {
  eyebrow?: Localized;
  title: Localized;
  subtitle: Localized;
}) {
  const t = useT();
  return (
    <section className="wrap">
      <div className="cat-head">
        {eyebrow ? <p className="eyebrow">{t(eyebrow)}</p> : null}
        <h1>{t(title)}</h1>
        <p>{t(subtitle)}</p>
      </div>
      <p className="cat-empty">
        {t({ en: "More here soon — check back shortly.", ro: "Mai multe aici în curând — revino curând." })}
      </p>
    </section>
  );
}
