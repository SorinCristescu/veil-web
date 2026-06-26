/** Minimal GeoJSON Feature shapes (avoids a dependency on @types/geojson). */
export type LineFeature = {
  type: "Feature";
  properties: Record<string, never>;
  geometry: { type: "LineString"; coordinates: number[][] };
};
export type PolygonFeature = {
  type: "Feature";
  properties: Record<string, never>;
  geometry: { type: "Polygon"; coordinates: number[][][] };
};

/** Build a GeoJSON LineString through ordered [lat, lng] points (for a route preview). */
export function lineThrough(points: Array<[number, number]>): LineFeature {
  return {
    type: "Feature",
    properties: {},
    geometry: { type: "LineString", coordinates: points.map(([lat, lng]) => [lng, lat]) },
  };
}

/** Approximate a geographic circle (center + radius in metres) as a GeoJSON polygon. */
export function circlePolygon(center: [number, number], radiusM: number, steps = 64): PolygonFeature {
  const [lat, lng] = center;
  const earth = 6_378_137; // metres
  const dLat = (radiusM / earth) * (180 / Math.PI);
  const dLng = dLat / Math.cos((lat * Math.PI) / 180);
  const ring: Array<[number, number]> = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (i / steps) * 2 * Math.PI;
    ring.push([lng + dLng * Math.cos(theta), lat + dLat * Math.sin(theta)]);
  }
  return { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } };
}

/** Bounding box [[minLng, minLat], [maxLng, maxLat]] enclosing all [lat, lng] points. */
export function boundsOf(points: Array<[number, number]>): [[number, number], [number, number]] | null {
  if (points.length === 0) return null;
  let minLat = Infinity, minLng = Infinity, maxLat = -Infinity, maxLng = -Infinity;
  for (const [lat, lng] of points) {
    minLat = Math.min(minLat, lat);
    maxLat = Math.max(maxLat, lat);
    minLng = Math.min(minLng, lng);
    maxLng = Math.max(maxLng, lng);
  }
  return [[minLng, minLat], [maxLng, maxLat]];
}
