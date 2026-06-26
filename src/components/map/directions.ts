import { lineThrough, type LineFeature } from "./geo";

const TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

/** A street-snapped route plus its walking distance/time (when the API answered). */
export type RouteResult = { feature: LineFeature; distanceM?: number; durationS?: number };

/**
 * Walking route that follows real streets/footpaths through ordered [lat, lng]
 * stops (Mapbox Directions API, `walking` profile). Visits the stops in the
 * given order and returns the path geometry plus the on-foot distance + duration.
 * Falls back to a straight line (no distance/time) if the token is missing or the
 * request fails, so the route preview always draws. Max 25 coordinates per call.
 */
export async function walkingRoute(points: Array<[number, number]>): Promise<RouteResult> {
  const pts = points.slice(0, 25);
  if (pts.length < 2 || !TOKEN) return { feature: lineThrough(pts) };

  const coords = pts.map(([lat, lng]) => `${lng},${lat}`).join(";");
  const url = `https://api.mapbox.com/directions/v5/mapbox/walking/${coords}?geometries=geojson&overview=full&access_token=${TOKEN}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return { feature: lineThrough(pts) };
    const data = (await res.json()) as {
      routes?: Array<{ geometry?: { type?: string; coordinates?: number[][] }; distance?: number; duration?: number }>;
    };
    const route = data.routes?.[0];
    const geom = route?.geometry;
    if (geom?.type === "LineString" && Array.isArray(geom.coordinates)) {
      return {
        feature: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: geom.coordinates } },
        distanceM: route?.distance,
        durationS: route?.duration,
      };
    }
    return { feature: lineThrough(pts) };
  } catch {
    return { feature: lineThrough(pts) };
  }
}
