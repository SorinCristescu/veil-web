import "server-only";

/** A real point of interest retrieved from OSM (never invented). */
export interface RawPoi {
  name: string;
  lat: number;
  lng: number;
  category?: string;
  osmId?: string;
  wikidataId?: string;
}

const NOMINATIM = "https://nominatim.openstreetmap.org/search";
const OVERPASS = "https://overpass-api.de/api/interpreter";
const UA = "VeilCreatorStudio/0.1 (grounding scout)";

/** Geocode "neighbourhood, city" → center coords via Nominatim. Returns null on failure. */
async function geocode(query: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const url = `${NOMINATIM}?q=${encodeURIComponent(query)}&format=json&limit=1`;
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = (await res.json()) as Array<{ lat: string; lon: string }>;
    if (!data.length) return null;
    return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
  } catch {
    return null;
  }
}

/**
 * Fetch REAL POIs (historic / tourism / notable amenities) within `radiusM` of
 * the geocoded area. Returns [] on any failure — the Scout falls back to the
 * offline stub so creation never blocks on a flaky external API.
 */
export async function fetchPois(opts: { city: string; neighbourhood?: string; radiusM?: number }): Promise<RawPoi[]> {
  const query = [opts.neighbourhood, opts.city].filter(Boolean).join(", ");
  const center = await geocode(query || opts.city);
  if (!center) return [];

  const radius = Math.min(Math.max(opts.radiusM ?? 800, 200), 3000);
  const ql = `
    [out:json][timeout:20];
    (
      node["historic"](around:${radius},${center.lat},${center.lng});
      node["tourism"~"attraction|museum|artwork|viewpoint"](around:${radius},${center.lat},${center.lng});
      node["amenity"~"place_of_worship|theatre|fountain"](around:${radius},${center.lat},${center.lng});
    );
    out body 60;`;

  try {
    const res = await fetch(OVERPASS, {
      method: "POST",
      headers: { "Content-Type": "text/plain", "User-Agent": UA },
      body: ql,
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { elements?: Array<{ id: number; lat: number; lon: number; tags?: Record<string, string> }> };
    const pois: RawPoi[] = (data.elements ?? [])
      .filter((e) => e.tags?.name && Number.isFinite(e.lat) && Number.isFinite(e.lon))
      .map((e) => ({
        name: e.tags!.name,
        lat: e.lat,
        lng: e.lon,
        category: e.tags!.historic ?? e.tags!.tourism ?? e.tags!.amenity,
        osmId: `node/${e.id}`,
        wikidataId: e.tags!.wikidata,
      }));
    // De-dupe by name.
    const seen = new Set<string>();
    return pois.filter((p) => (seen.has(p.name) ? false : (seen.add(p.name), true)));
  } catch {
    return [];
  }
}

/**
 * Fetch REAL historic / tourism POIs inside a map viewport bounding box. Powers
 * the Studio "Show landmarks" overlay — the creator pans the map and sees real
 * OSM attractions they can promote into the game. Returns [] on any failure.
 */
export async function fetchPoisInBbox(bbox: {
  south: number;
  west: number;
  north: number;
  east: number;
}): Promise<RawPoi[]> {
  // Guard against absurd boxes (whole-world queries time out / return huge data).
  const spanLat = Math.abs(bbox.north - bbox.south);
  const spanLng = Math.abs(bbox.east - bbox.west);
  if (!Number.isFinite(spanLat) || !Number.isFinite(spanLng) || spanLat > 0.4 || spanLng > 0.4) return [];

  const box = `${bbox.south},${bbox.west},${bbox.north},${bbox.east}`;
  const ql = `
    [out:json][timeout:20];
    (
      node["historic"](${box});
      node["tourism"~"attraction|museum|artwork|viewpoint"](${box});
      node["amenity"~"place_of_worship|theatre|fountain"](${box});
    );
    out body 80;`;

  try {
    const res = await fetch(OVERPASS, {
      method: "POST",
      headers: { "Content-Type": "text/plain", "User-Agent": UA },
      body: ql,
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as { elements?: Array<{ id: number; lat: number; lon: number; tags?: Record<string, string> }> };
    const pois: RawPoi[] = (data.elements ?? [])
      .filter((e) => e.tags?.name && Number.isFinite(e.lat) && Number.isFinite(e.lon))
      .map((e) => ({
        name: e.tags!.name,
        lat: e.lat,
        lng: e.lon,
        category: e.tags!.historic ?? e.tags!.tourism ?? e.tags!.amenity,
        osmId: `node/${e.id}`,
        wikidataId: e.tags!.wikidata,
      }));
    const seen = new Set<string>();
    return pois.filter((p) => (seen.has(p.name) ? false : (seen.add(p.name), true)));
  } catch {
    return [];
  }
}
