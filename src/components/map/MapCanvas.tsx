"use client";

import { type ReactNode } from "react";
import Map, { type MapProps } from "react-map-gl/mapbox";
import "mapbox-gl/dist/mapbox-gl.css";

const MAPBOX_TOKEN = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;

export type MapCanvasProps = Omit<MapProps, "mapboxAccessToken"> & {
  children?: ReactNode;
};

/**
 * Thin wrapper over react-map-gl's Mapbox map, used across the Studio for place
 * picking, route drawing, and geofence editing. Reads the public token from the
 * environment; renders a fallback notice when it is missing so the app degrades
 * gracefully before the token is configured.
 */
export function MapCanvas({ children, initialViewState, style, ...props }: MapCanvasProps) {
  if (!MAPBOX_TOKEN) {
    return (
      <div className="flex h-full min-h-64 w-full items-center justify-center rounded-xl border border-border bg-muted/40 text-sm text-muted-foreground">
        Set NEXT_PUBLIC_MAPBOX_TOKEN to enable the map.
      </div>
    );
  }

  return (
    <Map
      mapboxAccessToken={MAPBOX_TOKEN}
      mapStyle="mapbox://styles/mapbox/dark-v11"
      initialViewState={initialViewState ?? { longitude: 26.1025, latitude: 44.4268, zoom: 13 }}
      style={style ?? { width: "100%", height: "100%", minHeight: 320, borderRadius: 12 }}
      {...props}
    >
      {children}
    </Map>
  );
}
