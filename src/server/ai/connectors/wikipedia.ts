import "server-only";

/**
 * Grounded fact source for the Chronicler: a real encyclopedic extract + citation
 * for a place. Tries Romanian Wikipedia first (better coverage for RO cities),
 * then English. Returns null on any failure so research never blocks creation.
 */
export interface PlaceFacts {
  title: string;
  extract: string;
  description?: string;
  imageUrl?: string;
  sourceUrl: string;
  lang: "ro" | "en";
}

const UA = "VeilCreatorStudio/0.1 (chronicler)";

/** Find the best-matching article title on a given Wikipedia, or null. */
async function searchTitle(lang: string, query: string): Promise<string | null> {
  try {
    const url = `https://${lang}.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=1`;
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = (await res.json()) as { pages?: Array<{ key?: string; title?: string }> };
    return data.pages?.[0]?.key ?? data.pages?.[0]?.title ?? null;
  } catch {
    return null;
  }
}

/** Fetch a clean summary (intro extract + description + thumbnail + URL) for a title. */
async function fetchSummary(lang: "ro" | "en", title: string): Promise<PlaceFacts | null> {
  try {
    const url = `https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      title?: string;
      extract?: string;
      description?: string;
      thumbnail?: { source?: string };
      content_urls?: { desktop?: { page?: string } };
    };
    if (!data.extract) return null;
    return {
      title: data.title ?? title,
      extract: data.extract,
      description: data.description,
      imageUrl: data.thumbnail?.source,
      sourceUrl: data.content_urls?.desktop?.page ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
      lang,
    };
  } catch {
    return null;
  }
}

/** Retrieve a cited encyclopedic extract for a place (RO first, then EN). */
export async function fetchPlaceFacts(opts: { name: string; city: string }): Promise<PlaceFacts | null> {
  for (const lang of ["ro", "en"] as const) {
    // Search with the city as a light disambiguator, then fall back to the bare name.
    const title =
      (await searchTitle(lang, `${opts.name} ${opts.city}`)) ?? (await searchTitle(lang, opts.name));
    if (!title) continue;
    const summary = await fetchSummary(lang, title);
    if (summary) return summary;
  }
  return null;
}
