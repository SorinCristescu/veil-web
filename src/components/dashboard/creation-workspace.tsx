"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Marker, Source, Layer } from "react-map-gl/mapbox";
import { Check, MessageSquare, ChevronDown, RefreshCw, Sun, Moon, ArrowLeft, Landmark as LandmarkIcon, Plus, Footprints, MapPin, Pencil, Trash2, Route, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MapCanvas } from "@/components/map/MapCanvas";
import { lineThrough, circlePolygon, boundsOf, type LineFeature } from "@/components/map/geo";
import { walkingRoute } from "@/components/map/directions";
import { PhaseToolbar, type PhaseToolbarItem } from "./phase-toolbar";
import { CoDirectorChat } from "./co-director-chat";
import { DeleteGameButton } from "./delete-game-button";
import { PHASES, locateStatus, isStageReached, isStageComplete, phaseById, type PhaseId } from "./creation-stages";
import { gameStatusPill } from "./status";
import { approvePlaces, findMorePlaces, togglePlaceSelected, fetchLandmarks, addLandmarkPlace, addManualPlace, renamePlace, movePlace, removePlace, researchPlaces, type Landmark } from "@/app/(studio)/studio/games/[id]/actions";
import type { ChatMessage } from "@/server/ai/spec";

export type UiPlace = {
  id: string;
  name: string;
  coords: [number, number];
  storyPotential?: number;
  category?: string;
  osmId?: string;
  wikidataId?: string;
  selected: boolean;
  verification?: string;
  researched?: boolean;
  facts?: { text: string; sourceUrl?: string }[];
  imageUrl?: string;
};

export interface WorkspaceSpec {
  status: string;
  brief?: { city: string; theme: string } | null;
  area?: { center: [number, number]; radiusM: number } | null;
  places: UiPlace[];
  targetSteps: number;
  chat: ChatMessage[];
  budgetUsd: number;
}

/** Brand gold (chosen places, route, search area) and the cool tone for addable landmarks. */
const BRAND = "#d9ac55";
const LANDMARK_TONE = "#8aa0c0";

/** Minimal slice of the mapbox-gl Map we drive (captured from react-map-gl's onLoad). */
type MapInstance = {
  getBounds: () => { getSouth(): number; getWest(): number; getNorth(): number; getEast(): number } | null;
  getCenter: () => { lat: number; lng: number };
  fitBounds: (b: [[number, number], [number, number]], opts?: Record<string, unknown>) => void;
  setConfigProperty?: (scope: string, prop: string, value: string) => void;
};

export function CreationWorkspace({
  gameId,
  title,
  status,
  cityName,
  spec,
}: {
  gameId: string;
  title: string;
  status: string;
  cityName: string | null;
  spec: WorkspaceSpec | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const located = locateStatus(status);
  const urlPhase = (searchParams.get("phase") as PhaseId | null) ?? located.phaseId;
  const urlStage = searchParams.get("stage") ?? located.stageId;

  const [activePhase, setActivePhase] = useState<PhaseId>(urlPhase);
  const [activeStage, setActiveStage] = useState<string>(urlStage);
  const [chatOpen, setChatOpen] = useState(false);
  const [hoveredPlace, setHoveredPlace] = useState<string | null>(null);
  const [mapDark, setMapDark] = useState(true);

  const syncUrl = useCallback(
    (phase: string, stage: string) => {
      const params = new URLSearchParams(searchParams.toString());
      params.set("phase", phase);
      params.set("stage", stage);
      router.replace(`${pathname}?${params.toString()}`, { scroll: false });
    },
    [router, pathname, searchParams],
  );

  const selectPhase = (phaseId: string) => {
    const phase = phaseById(phaseId);
    if (!phase) return;
    // Prefer the active stage if it belongs to this phase, else the first reached stage.
    const reached = phase.stages.find((s) => isStageReached(s.statuses, status));
    const stageId = (phase.stages.find((s) => s.id === activeStage) ?? reached ?? phase.stages[0]).id;
    setActivePhase(phaseId as PhaseId);
    setActiveStage(stageId);
    syncUrl(phaseId, stageId);
  };

  const selectStage = (stageId: string) => {
    setActiveStage(stageId);
    syncUrl(activePhase, stageId);
  };

  const toolbarItems: PhaseToolbarItem[] = useMemo(
    () =>
      PHASES.map((p) => {
        // Count only finished stages — the current/in-progress stage is not "done".
        const done = p.stages.filter((s) => isStageComplete(s.statuses, status)).length;
        return { id: p.id, title: p.title, icon: p.icon, progress: `${done}/${p.stages.length}` };
      }),
    [status],
  );

  const phase = phaseById(activePhase) ?? PHASES[0];
  const pill = gameStatusPill(status);
  const [places, setPlaces] = useState<UiPlace[]>(spec?.places ?? []);
  const [placesBusy, startPlaces] = useTransition();
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [placesNote, setPlacesNote] = useState<string | null>(null);
  const center = places[0]?.coords;
  const targetSteps = spec?.targetSteps ?? 6;
  const selectedCount = places.filter((p) => p.selected).length;
  // Living pool: the Places stage stays editable whenever you're on it, even after
  // approval — go back, add/remove/research more. (Only step-linking, in Build, locks.)
  const canTogglePlaces = activeStage === "places";

  // Selected places in their list order — numbered markers + the route preview line.
  const selectedOrdered = useMemo(() => places.filter((p) => p.selected), [places]);

  // Route preview (orientative): draw a straight line immediately, then snap it to
  // real streets (Mapbox Directions, walking) once the request returns — with on-foot
  // distance/time. Toggleable, since it's only a guide while curating.
  const [showRoute, setShowRoute] = useState(false);
  const [routeGeo, setRouteGeo] = useState<LineFeature | null>(null);
  const [routeInfo, setRouteInfo] = useState<{ distanceM?: number; durationS?: number } | null>(null);
  useEffect(() => {
    const pts = selectedOrdered.map((p) => p.coords);
    if (!showRoute || pts.length < 2) {
      setRouteGeo(null);
      setRouteInfo(null);
      return;
    }
    setRouteGeo(lineThrough(pts));
    let cancelled = false;
    walkingRoute(pts).then((res) => {
      if (cancelled) return;
      setRouteGeo(res.feature);
      setRouteInfo({ distanceM: res.distanceM, durationS: res.durationS });
    });
    return () => {
      cancelled = true;
    };
  }, [selectedOrdered, showRoute]);
  const areaFeature = useMemo(
    () => (spec?.area ? circlePolygon(spec.area.center, spec.area.radiusM) : null),
    [spec?.area],
  );

  // --- Map instance (raw mapbox-gl Map, captured on load): drives the day/night
  // preset, fit-to-places, and the viewport landmark fetch.
  const mapRef = useRef<MapInstance | null>(null);
  const applyPreset = useCallback((dark: boolean) => {
    mapRef.current?.setConfigProperty?.("basemap", "lightPreset", dark ? "night" : "day");
  }, []);
  useEffect(() => applyPreset(mapDark), [mapDark, applyPreset]);

  const fitToPlaces = useCallback(() => {
    const b = boundsOf(places.map((p) => p.coords));
    if (b && mapRef.current) mapRef.current.fitBounds(b, { padding: 60, maxZoom: 15, duration: 600 });
  }, [places]);

  // Landmarks overlay (real OSM attractions in the current viewport).
  const [showLandmarks, setShowLandmarks] = useState(false);
  const [landmarks, setLandmarks] = useState<Landmark[]>([]);
  const [landmarksBusy, startLandmarks] = useTransition();

  const loadLandmarks = useCallback(() => {
    const bounds = mapRef.current?.getBounds();
    if (!bounds) return;
    startLandmarks(async () => {
      const res = await fetchLandmarks(gameId, {
        south: bounds.getSouth(),
        west: bounds.getWest(),
        north: bounds.getNorth(),
        east: bounds.getEast(),
      });
      if (res.ok) setLandmarks(res.landmarks);
    });
  }, [gameId]);

  const toggleLandmarks = () => setShowLandmarks((v) => !v);

  // Load on toggle-on (and clear on toggle-off). onMoveEnd refreshes as you pan.
  useEffect(() => {
    if (showLandmarks) loadLandmarks();
    else setLandmarks([]);
  }, [showLandmarks, loadLandmarks]);

  const addLandmark = (lm: Landmark) =>
    startPlaces(async () => {
      setPlacesError(null);
      const res = await addLandmarkPlace(gameId, lm);
      if (res.ok) {
        setPlaces(res.places);
        setLandmarks((cur) => cur.filter((l) => l.name.toLowerCase() !== lm.name.toLowerCase()));
      } else {
        setPlacesError(res.error);
      }
    });

  // --- Drop a manual place: a draggable pin you release onto the map.
  const [addingPlace, setAddingPlace] = useState(false);
  const [draftCoords, setDraftCoords] = useState<[number, number] | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; name: string } | null>(null);
  const dropLockRef = useRef(false); // guards against a duplicate dragend firing twice

  const startAddPlace = () => {
    const c = mapRef.current?.getCenter();
    dropLockRef.current = false;
    setDraftCoords(c ? [c.lat, c.lng] : center ?? [44.4268, 26.1025]);
    setAddingPlace(true);
  };
  const cancelAddPlace = () => {
    setAddingPlace(false);
    setDraftCoords(null);
  };
  const dropNewPlace = (lat: number, lng: number) => {
    if (dropLockRef.current) return; // only one place per drop
    dropLockRef.current = true;
    setAddingPlace(false); // remove the draft pin immediately so it can't fire again
    setDraftCoords(null);
    startPlaces(async () => {
      setPlacesError(null);
      try {
        const res = await addManualPlace(gameId, [lat, lng]);
        if (res.ok) {
          setPlaces(res.places);
          if (res.newId) setEditingId(res.newId); // open the name for editing right away
        } else {
          setPlacesError(res.error);
        }
      } finally {
        dropLockRef.current = false;
      }
    });
  };
  const saveName = (id: string, name: string) =>
    startPlaces(async () => {
      const res = await renamePlace(gameId, id, name);
      if (res.ok) setPlaces(res.places);
      setEditingId(null);
    });
  const handleMovePlace = (id: string, lat: number, lng: number) =>
    startPlaces(async () => {
      setPlacesError(null);
      const res = await movePlace(gameId, id, [lat, lng]);
      if (res.ok) setPlaces(res.places);
      else setPlacesError(res.error);
    });
  const deletePlace = (id: string) =>
    startPlaces(async () => {
      setPlacesError(null);
      const res = await removePlace(gameId, id);
      if (res.ok) setPlaces(res.places);
      else setPlacesError(res.error);
    });
  const runResearch = () =>
    startPlaces(async () => {
      setPlacesError(null);
      const res = await researchPlaces(gameId);
      if (res.ok) setPlaces(res.places);
      else setPlacesError(res.error);
    });

  const togglePlace = (id: string) =>
    startPlaces(async () => {
      setPlacesError(null);
      const res = await togglePlaceSelected(gameId, id);
      if (res.ok) setPlaces(res.places);
      else setPlacesError(res.error);
    });
  const findMore = () =>
    startPlaces(async () => {
      setPlacesError(null);
      setPlacesNote(null);
      const res = await findMorePlaces(gameId);
      if (res.ok) {
        setPlaces(res.places);
        if (res.addedCount === 0) setPlacesNote("No more new places nearby — try widening the area or drop a pin.");
      } else {
        setPlacesError(res.error);
      }
    });
  const approve = () =>
    startPlaces(async () => {
      setPlacesError(null);
      const res = await approvePlaces(gameId);
      if (res.ok) {
        selectStage("research");
        router.refresh();
      } else {
        setPlacesError(res.error);
      }
    });

  return (
    <div className="flex h-[calc(100dvh-7rem)] min-h-[560px] flex-col">
      {/* Header: title/subtitle · phase toolbar · actions */}
      <div className="grid grid-cols-1 items-center gap-3 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        <div className="min-w-0">
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-primary"
          >
            <ArrowLeft className="size-3.5" /> Studio
          </Link>
          <h1 className="mt-1 truncate text-2xl">{title || "Untitled game"}</h1>
          <p className="mt-1 truncate text-sm text-sidebar-foreground/60">
            {pill.label} · {cityName ?? spec?.brief?.city ?? "—"}
            {spec ? ` · $${spec.budgetUsd.toFixed(2)}` : ""}
          </p>
        </div>
        <div className="flex justify-center">
          <PhaseToolbar items={toolbarItems} value={activePhase} onValueChange={selectPhase} />
        </div>
        <div className="flex justify-end gap-2">
          {/* Preview / Submit land in Phase 4 */}
          <DeleteGameButton gameId={gameId} title={title} />
        </div>
      </div>

      {/* Stepper: named badges; fulfilled (and preceding lines) in brand color */}
      <div className="mt-5 flex items-center px-4">
        {phase.stages.map((s, i) => {
          const complete = isStageComplete(s.statuses, status);
          const reached = isStageReached(s.statuses, status);
          const active = s.id === activeStage;
          return (
            <Fragment key={s.id}>
              {i > 0 ? (
                // a step's preceding line turns brand once that step is completed
                <div className={cn("h-0.5 flex-1", complete ? "bg-primary" : "bg-border")} />
              ) : null}
              <button
                type="button"
                onClick={() => selectStage(s.id)}
                title={reached ? `Go to ${s.title}` : `${s.title} — not reached yet`}
                className={cn(
                  "shrink-0 cursor-pointer rounded-full border px-3.5 py-1 text-xs font-medium transition-colors",
                  complete
                    ? "border-primary bg-primary text-background"
                    : "border-border bg-background text-border hover:text-foreground",
                  active && "ring-2 ring-primary/20",
                )}
              >
                {s.title}
              </button>
            </Fragment>
          );
        })}
      </div>

      {/* Body: places (narrow) | map (wide) */}
      <div className="mt-5 grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[3fr_7fr]">
        <section className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card">
          {activeStage === "places" ? (
            <PlacesPanel
              places={places}
              targetSteps={targetSteps}
              selectedCount={selectedCount}
              status={status}
              busy={placesBusy}
              error={placesError}
              note={placesNote}
              editingId={editingId}
              onToggle={togglePlace}
              onStartEdit={setEditingId}
              onSaveName={saveName}
              onDelete={(id) => {
                const pl = places.find((x) => x.id === id);
                setPendingDelete({ id, name: pl?.name ?? "this place" });
              }}
              onFindMore={findMore}
              onApprove={approve}
            />
          ) : activeStage === "research" ? (
            <ResearchPanel places={places} busy={placesBusy} error={placesError} onResearch={runResearch} />
          ) : (
            <div className="overflow-y-auto p-5">
              <StagePlaceholder stageId={activeStage} />
            </div>
          )}
        </section>

        <div className="relative isolate hidden min-h-0 overflow-hidden rounded-lg border border-border bg-card lg:block">
          {/* Map controls: theme + landmark discovery */}
          <div className="absolute right-2 top-2 z-30 flex flex-col gap-2">
            <button
              type="button"
              onClick={() => setMapDark((v) => !v)}
              aria-label="Toggle map theme"
              className="flex size-8 items-center justify-center rounded-md bg-black text-brand-relic shadow-sm transition-all hover:shadow-[0_0_18px_-2px_var(--brand-relic)]"
            >
              {mapDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
            {canTogglePlaces ? (
              <button
                type="button"
                onClick={toggleLandmarks}
                aria-label="Show nearby landmarks"
                title="Show real historic sites & attractions in view"
                className={cn(
                  "flex size-8 items-center justify-center rounded-md bg-black shadow-sm transition-all hover:shadow-[0_0_18px_-2px_var(--brand-relic)]",
                  showLandmarks ? "text-brand-relic" : "text-white/60 hover:text-white",
                )}
              >
                <LandmarkIcon className="size-4" />
              </button>
            ) : null}
            {canTogglePlaces ? (
              <button
                type="button"
                onClick={addingPlace ? cancelAddPlace : startAddPlace}
                aria-label="Drop a new place"
                title="Drop a pin to add your own place"
                className={cn(
                  "flex size-8 items-center justify-center rounded-md bg-black shadow-sm transition-all hover:shadow-[0_0_18px_-2px_var(--brand-relic)]",
                  addingPlace ? "text-brand-relic" : "text-white/60 hover:text-white",
                )}
              >
                <MapPin className="size-4" />
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setShowRoute((v) => !v)}
              aria-label="Toggle route preview"
              title="Show/hide the walking route & estimated time (orientative)"
              className={cn(
                "flex size-8 items-center justify-center rounded-md bg-black shadow-sm transition-all hover:shadow-[0_0_18px_-2px_var(--brand-relic)]",
                showRoute ? "text-brand-relic" : "text-white/60 hover:text-white",
              )}
            >
              <Route className="size-4" />
            </button>
          </div>

          {/* Estimated walk for the chosen route */}
          {routeInfo?.durationS != null ? (
            <div className="absolute left-2 top-2 z-30 rounded-md bg-card/90 px-2.5 py-1.5 text-xs font-medium text-foreground shadow-sm backdrop-blur">
              <span className="inline-flex items-center gap-1.5">
                <Footprints className="size-3.5 text-primary" />
                ~{Math.max(1, Math.round(routeInfo.durationS / 60))} min on foot
                {routeInfo.distanceM != null ? (
                  <span className="text-muted-foreground">
                    · {routeInfo.distanceM >= 1000 ? `${(routeInfo.distanceM / 1000).toFixed(1)} km` : `${Math.round(routeInfo.distanceM)} m`}
                  </span>
                ) : null}
              </span>
            </div>
          ) : null}

          {/* Drop-a-pin instruction */}
          {addingPlace ? (
            <div className="absolute left-1/2 top-2 z-30 -translate-x-1/2 rounded-md bg-card/95 px-3 py-1.5 text-xs font-medium text-foreground shadow-sm backdrop-blur">
              Drag the pin and release to drop a new place ·{" "}
              <button type="button" onClick={cancelAddPlace} className="text-muted-foreground underline-offset-2 hover:text-foreground hover:underline">
                Cancel
              </button>
            </div>
          ) : null}

          {/* Landmark legend / count */}
          {showLandmarks ? (
            <div className="absolute bottom-2 left-2 z-30 rounded-md bg-card/90 px-2.5 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur">
              <span className="inline-flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-full border-2" style={{ borderColor: LANDMARK_TONE }} />
                {landmarksBusy
                  ? "Finding attractions…"
                  : landmarks.length
                    ? `${landmarks.length} nearby — click a pin to add`
                    : "No attractions in view — pan or zoom out"}
              </span>
            </div>
          ) : null}

          <MapCanvas
            mapStyle="mapbox://styles/mapbox/standard"
            initialViewState={center ? { longitude: center[1], latitude: center[0], zoom: 14 } : undefined}
            // isolate: confine the markers' z-index INSIDE the map so they can never
            // render above the controls/chips overlaid on top of it.
            style={{ width: "100%", height: "100%", borderRadius: 0, minHeight: 0, isolation: "isolate" }}
            onLoad={(e) => {
              mapRef.current = e.target as unknown as MapInstance;
              applyPreset(mapDark);
              fitToPlaces();
            }}
            onMoveEnd={() => {
              if (showLandmarks) loadLandmarks();
            }}
          >
            {/* Search-area outline (the Scout's coverage) */}
            {areaFeature ? (
              <Source id="veil-area" type="geojson" data={areaFeature}>
                <Layer id="veil-area-fill" type="fill" slot="bottom" paint={{ "fill-color": BRAND, "fill-opacity": 0.05, "fill-emissive-strength": 1 }} />
                <Layer
                  id="veil-area-line"
                  type="line"
                  slot="bottom"
                  paint={{ "line-color": BRAND, "line-width": 1.5, "line-opacity": 0.4, "line-dasharray": [2, 2], "line-emissive-strength": 1 }}
                />
              </Source>
            ) : null}

            {/* Route preview through the chosen places, in order (snapped to streets) */}
            {routeGeo ? (
              <Source id="veil-route" type="geojson" data={routeGeo}>
                <Layer
                  id="veil-route-line"
                  type="line"
                  slot="top"
                  layout={{ "line-cap": "round", "line-join": "round" }}
                  // emissive-strength: 1 keeps the brand color true under the Standard
                  // night lighting (otherwise the line is darkened to near-black).
                  paint={{ "line-color": BRAND, "line-width": 4, "line-opacity": 1, "line-emissive-strength": 1 }}
                />
              </Source>
            ) : null}

            {/* Addable real landmarks in the current viewport */}
            {showLandmarks
              ? landmarks.map((lm) => (
                  <Marker key={lm.osmId ?? lm.name} longitude={lm.coords[1]} latitude={lm.coords[0]} anchor="bottom">
                    <button
                      type="button"
                      onClick={() => addLandmark(lm)}
                      title={`Add ${lm.name}`}
                      className="group/lm relative flex flex-col items-center"
                    >
                      <span className="pointer-events-none absolute bottom-full z-[1001] mb-1 hidden max-w-[180px] truncate whitespace-nowrap rounded-md bg-foreground px-2 py-1 text-xs font-medium text-background shadow-md group-hover/lm:block">
                        {lm.name}
                        {lm.category ? <span className="opacity-70"> · {lm.category}</span> : null}
                      </span>
                      <span
                        className="flex size-5 items-center justify-center rounded-full border-2 bg-card shadow-sm transition-transform hover:scale-110"
                        style={{ borderColor: LANDMARK_TONE, color: LANDMARK_TONE }}
                      >
                        <Plus className="size-3" />
                      </span>
                    </button>
                  </Marker>
                ))
              : null}

            {/* Draggable draft pin — release to drop a new place */}
            {addingPlace && draftCoords ? (
              <Marker
                longitude={draftCoords[1]}
                latitude={draftCoords[0]}
                anchor="bottom"
                draggable
                style={{ zIndex: 1200 }}
                onDragEnd={(e) => dropNewPlace(e.lngLat.lat, e.lngLat.lng)}
              >
                <span className="block animate-bounce cursor-grab drop-shadow-lg active:cursor-grabbing">
                  <Image src="/brand/veil-marker.svg" alt="" width={28} height={38} priority />
                </span>
              </Marker>
            ) : null}

            {/* The game's places (chosen ones show the Veil mark) */}
            {places.map((p) => {
              // Manually-dropped pins (no OSM ref) can be repositioned; scouted pins stay put.
              const movable = canTogglePlaces && !p.osmId;
              return (
                <Marker
                  key={p.id}
                  longitude={p.coords[1]}
                  latitude={p.coords[0]}
                  anchor="bottom"
                  draggable={movable}
                  onDragEnd={movable ? (e) => handleMovePlace(p.id, e.lngLat.lat, e.lngLat.lng) : undefined}
                  style={{ zIndex: hoveredPlace === p.id ? 1000 : p.selected ? 500 : undefined }}
                >
                  <div
                    className="group relative flex flex-col items-center"
                    onMouseEnter={() => setHoveredPlace(p.id)}
                    onMouseLeave={() => setHoveredPlace((cur) => (cur === p.id ? null : cur))}
                  >
                    <div className="pointer-events-none absolute bottom-full z-[1001] mb-1 hidden whitespace-nowrap rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground shadow-md group-hover:block">
                      {p.name}
                      {p.category ? <span className="opacity-70"> · {p.category}</span> : null}
                      {canTogglePlaces ? (
                        <span className="ml-1.5 opacity-70">
                          {p.selected ? "· click to remove" : "· click to choose"}
                          {movable ? " · drag to move" : ""}
                        </span>
                      ) : null}
                    </div>
                    <span
                      role={canTogglePlaces ? "button" : undefined}
                      onClick={(e) => {
                        if (!canTogglePlaces || placesBusy) return;
                        e.stopPropagation();
                        togglePlace(p.id);
                      }}
                      className={cn(
                        "block origin-bottom drop-shadow-md transition-all",
                        canTogglePlaces ? "cursor-pointer" : "cursor-default",
                        canTogglePlaces && !p.selected ? "opacity-50 hover:opacity-100" : "opacity-100",
                        p.selected ? "scale-110" : "",
                      )}
                    >
                      <Image
                        src={p.selected ? "/brand/veil-marker.svg" : "/brand/veil-marker-plain.svg"}
                        alt=""
                        width={22}
                        height={30}
                        priority
                      />
                    </span>
                  </div>
                </Marker>
              );
            })}
          </MapCanvas>
        </div>
      </div>

      {/* Co-director chat: full-width, collapsible */}
      <div className="mt-4 overflow-hidden rounded-lg border border-border bg-card">
        <button
          type="button"
          onClick={() => setChatOpen((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-2.5 text-sm font-medium text-foreground"
        >
          <span className="inline-flex items-center gap-2">
            <MessageSquare className="size-4 text-muted-foreground" /> Co-director
          </span>
          <ChevronDown className={cn("size-4 text-muted-foreground transition-transform", chatOpen && "rotate-180")} />
        </button>
        {chatOpen ? (
          <div className="flex h-72 flex-col border-t border-border">
            <CoDirectorChat gameId={gameId} initialMessages={spec?.chat ?? []} enabled={!!spec} />
          </div>
        ) : null}
      </div>

      {/* Confirm before deleting a place */}
      <Dialog open={!!pendingDelete} onOpenChange={(o) => { if (!o) setPendingDelete(null); }}>
        <DialogContent className="dash-grotesk">
          <DialogHeader>
            <DialogTitle>Delete {pendingDelete ? `“${pendingDelete.name}”` : "this place"}?</DialogTitle>
            <DialogDescription>
              This removes the place from your game. You can drop a new pin again later.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={placesBusy}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={placesBusy}
              onClick={() => {
                if (pendingDelete) deletePlace(pendingDelete.id);
                setPendingDelete(null);
              }}
            >
              {placesBusy ? "Deleting…" : "Yes, delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function ResearchPanel({
  places,
  busy,
  error,
  onResearch,
}: {
  places: UiPlace[];
  busy: boolean;
  error: string | null;
  onResearch: () => void;
}) {
  const done = places.filter((p) => p.researched).length;
  const pending = places.length - done;

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 className="text-lg text-heading">Research</h2>
        <span className="font-[family-name:var(--font-grotesk)] text-xs tabular-nums text-muted-foreground">
          <b className="text-foreground">{done}</b>/{places.length} with cited facts
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {places.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">Approve places first — research fills in cited facts for each.</p>
        ) : (
          <ul className="space-y-2">
            {places.map((p) => (
              <li key={p.id} className="rounded-lg border border-border p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-heading">{p.name}</div>
                    {p.facts && p.facts.length ? (
                      <ul className="mt-1.5 space-y-1">
                        {p.facts.map((f, i) => (
                          <li key={i} className="text-xs leading-snug text-muted-foreground">
                            • {f.text}{" "}
                            {f.sourceUrl ? (
                              <a href={f.sourceUrl} target="_blank" rel="noreferrer" className="text-primary underline-offset-2 hover:underline">
                                source
                              </a>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-1 text-xs text-muted-foreground">No cited facts yet.</p>
                    )}
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium",
                      p.researched ? "bg-success/15 text-success" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {p.researched ? "researched" : "pending"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="shrink-0 border-t border-border px-5 py-3">
        {error ? <p className="mb-2 text-sm text-destructive">{error}</p> : null}
        <Button onClick={onResearch} disabled={busy || pending === 0}>
          <BookOpen className="size-4" />
          {busy ? "Researching…" : pending > 0 ? `Research ${pending} place${pending === 1 ? "" : "s"}` : "All researched"}
        </Button>
      </div>
    </>
  );
}

function StagePlaceholder({ stageId }: { stageId: string }) {
  return (
    <div>
      <h2 className="text-lg capitalize text-heading">{stageId}</h2>
      <p className="mt-1 text-sm text-muted-foreground">This stage&rsquo;s panel is coming up next in the build.</p>
    </div>
  );
}

function PlacesPanel({
  places,
  targetSteps,
  selectedCount,
  status,
  busy,
  error,
  note,
  editingId,
  onToggle,
  onStartEdit,
  onSaveName,
  onDelete,
  onFindMore,
  onApprove,
}: {
  places: UiPlace[];
  targetSteps: number;
  selectedCount: number;
  status: string;
  busy: boolean;
  error: string | null;
  note: string | null;
  editingId: string | null;
  onToggle: (id: string) => void;
  onStartEdit: (id: string) => void;
  onSaveName: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onFindMore: () => void;
  onApprove: () => void;
}) {
  const scouting = status === "scouting";
  const over = selectedCount > targetSteps;
  // Living pool: the list stays editable whenever you're on Places (even after
  // approval) so you can come back to add/remove/research more.

  return (
    <>
      {/* Fixed header + live counts */}
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 className="text-lg text-heading">Places</h2>
        <div className="flex items-center gap-3 font-[family-name:var(--font-grotesk)] text-xs tabular-nums">
          <span className="text-muted-foreground">
            Found <b className="text-foreground">{places.length}</b>
          </span>
          <span className={over ? "text-warning" : "text-muted-foreground"}>
            Chosen <b className={over ? "text-warning" : "text-foreground"}>{selectedCount}</b>
          </span>
          <span className="text-muted-foreground">
            Target <b className="text-foreground">{targetSteps}</b>
          </span>
        </div>
      </div>

      {/* Scrollable list */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {places.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">
            {scouting ? "The Scout is finding real places near your area…" : "No places yet — submit the brief to run the Scout."}
          </p>
        ) : (
          <ul className="space-y-2">
            {places.map((p) => {
              const osmHref = p.osmId ? `https://www.openstreetmap.org/${p.osmId}` : null;
              const wdHref = p.wikidataId ? `https://www.wikidata.org/wiki/${p.wikidataId}` : null;
              const hasMeta = p.category || osmHref || wdHref;
              // Only manually-dropped places are editable; agent places stay as provided.
              const manual = !p.osmId;
              return (
                <li
                  key={p.id}
                  className={cn(
                    "overflow-hidden rounded-lg border transition-colors",
                    p.selected ? "border-primary bg-primary/10" : "border-border hover:border-primary/40",
                  )}
                >
                  {manual && editingId === p.id ? (
                    <input
                      autoFocus
                      defaultValue={p.name}
                      onFocus={(e) => e.currentTarget.select()}
                      onBlur={(e) => onSaveName(p.id, e.currentTarget.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") e.currentTarget.blur();
                        if (e.key === "Escape") onSaveName(p.id, p.name);
                      }}
                      className="w-full bg-transparent px-3 py-2 text-sm font-medium text-primary outline-none"
                    />
                  ) : (
                    <div className="flex items-stretch">
                      <button
                        type="button"
                        onClick={() => onToggle(p.id)}
                        disabled={busy}
                        className="flex flex-1 items-center justify-between gap-3 px-3 py-2 text-left"
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          {p.researched ? (
                            <span
                              title="Researched — has cited facts"
                              className="inline-flex size-1.5 shrink-0 rounded-full bg-success"
                            />
                          ) : null}
                          <span className={cn("truncate text-sm", p.selected ? "font-medium text-primary" : "text-heading")}>{p.name}</span>
                        </span>
                        {typeof p.storyPotential === "number" ? (
                          <span className="font-[family-name:var(--font-grotesk)] text-xs tabular-nums text-muted-foreground">
                            {Math.round(p.storyPotential * 100)}%
                          </span>
                        ) : null}
                      </button>
                      {/* Edit/delete only for manually-dropped places. */}
                      {manual ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onStartEdit(p.id)}
                            disabled={busy}
                            title="Rename"
                            aria-label="Rename place"
                            className="flex items-center px-2 text-muted-foreground transition-colors hover:text-primary"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(p.id)}
                            disabled={busy}
                            title="Delete"
                            aria-label="Delete place"
                            className="flex items-center px-2.5 text-muted-foreground transition-colors hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  )}
                  {hasMeta ? (
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-3 pb-2 text-[11px] text-muted-foreground">
                      {p.category ? <span className="capitalize">{p.category}</span> : null}
                      {osmHref ? (
                        <a href={osmHref} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-primary hover:underline">
                          OSM
                        </a>
                      ) : null}
                      {wdHref ? (
                        <a href={wdHref} target="_blank" rel="noreferrer" className="underline-offset-2 hover:text-primary hover:underline">
                          Wikidata
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Fixed footer */}
      <div className="shrink-0 border-t border-border px-5 py-3">
        {error ? <p className="mb-2 text-sm text-destructive">{error}</p> : null}
        {note ? <p className="mb-2 text-xs text-muted-foreground">{note}</p> : null}
        {over ? (
          <p className="mb-2 text-xs text-warning">You&rsquo;ve chosen more places than your {targetSteps}-step target.</p>
        ) : null}
        <div className="flex items-center gap-2">
          <Button onClick={onApprove} disabled={busy || selectedCount === 0}>
            <Check className="size-4" /> {busy ? "Working…" : "Approve selected"}
          </Button>
          <Button variant="outline" onClick={onFindMore} disabled={busy}>
            <RefreshCw className="size-4" /> Find more
          </Button>
        </div>
      </div>
    </>
  );
}
