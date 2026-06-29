"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Marker, Source, Layer } from "react-map-gl/mapbox";
import { Check, MessageSquare, ChevronDown, ChevronRight, RefreshCw, Sun, Moon, ArrowLeft, Landmark as LandmarkIcon, Plus, Footprints, MapPin, Pencil, Trash2, Route, BookOpen, Book, Flag, GripVertical } from "lucide-react";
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
import { approvePlaces, findMorePlaces, togglePlaceSelected, fetchLandmarks, addLandmarkPlace, addManualPlace, renamePlace, movePlace, removePlace, researchPlaces, reorderPlaces, updateStartPoint, draftNarrative, generateSteps, runQa, submitForReview, type Landmark } from "@/app/(studio)/studio/games/[id]/actions";
import { BuildSetupSheet } from "./build-setup-sheet";
import type { ChatMessage, GameStep, Narrative, QaReport } from "@/server/ai/spec";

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
  /** Deferred Build-phase inputs (collected when entering Build) for prefilling. */
  build: { difficulty: number; targetDurationMin: number; tone: string; brandVoice: string };
  /** Optional game start point (Build/Route), stored on the brief — not a step. */
  startPoint?: { coords: [number, number]; name: string } | null;
  /** Drafted story (Build/Story), written by the Narrative Designer. */
  narrative?: Narrative | null;
  /** Per-stop puzzles (Build/Steps), written by the Puzzle Designer ↔ Playtester loop. */
  steps?: GameStep[] | null;
  /** Readiness report (Ship/QA), written by the QA gate. */
  qa?: QaReport | null;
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
  flyTo: (opts: { center: [number, number]; zoom?: number; duration?: number }) => void;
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
  // Status drives the stepper/toolbar. Track it client-side so an approve advances
  // the stepper immediately (the server prop updates via refresh, but not in time).
  const [liveStatus, setLiveStatus] = useState(status);
  useEffect(() => setLiveStatus(status), [status]);

  // Build artifacts produced by the agents (kept client-side so the stepper marks a
  // stage done the moment its output exists — not after the next stage starts).
  const [narrative, setNarrative] = useState(spec?.narrative ?? null);
  const [steps, setSteps] = useState(spec?.steps ?? null);
  const [qa, setQa] = useState(spec?.qa ?? null);

  // A stage is "done" when its output exists (Build) or the status has passed it
  // (everything else). This is what the stepper + phase progress count.
  const stageDone = useCallback(
    (stageId: string, statuses: string[]) => {
      if (stageId === "story") return !!narrative;
      if (stageId === "steps") return !!steps?.length;
      if (stageId === "route") return !!narrative || !!steps?.length; // a drafted story implies the route is set
      if (stageId === "qa") return !!qa?.ready;
      return isStageComplete(statuses, liveStatus);
    },
    [narrative, steps, qa, liveStatus],
  );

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
    const reached = phase.stages.find((s) => isStageReached(s.statuses, liveStatus));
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
        const done = p.stages.filter((s) => stageDone(s.id, s.statuses)).length;
        return { id: p.id, title: p.title, icon: p.icon, progress: `${done}/${p.stages.length}` };
      }),
    [stageDone],
  );

  // Show the phase that CONTAINS the active stage, so the stepper and the current
  // stage can never drift out of sync (a stage belongs to exactly one phase).
  const phase = PHASES.find((p) => p.stages.some((s) => s.id === activeStage)) ?? phaseById(activePhase) ?? PHASES[0];
  const pill = gameStatusPill(liveStatus);
  const [places, setPlaces] = useState<UiPlace[]>(spec?.places ?? []);
  const [placesBusy, startPlaces] = useTransition();
  const [placesError, setPlacesError] = useState<string | null>(null);
  const [placesNote, setPlacesNote] = useState<string | null>(null);
  // Which footer action is running, so the spinner lands on the right button.
  const [pendingAction, setPendingAction] = useState<"find" | "approve" | "research" | "story" | "steps" | "qa" | "submit" | null>(null);
  const center = places[0]?.coords;
  const targetSteps = spec?.targetSteps ?? 6;
  const selectedCount = places.filter((p) => p.selected).length;
  // Living pool: the Places stage stays editable whenever you're on it, even after
  // approval — go back, add/remove/research more. (Only step-linking, in Build, locks.)
  const canTogglePlaces = activeStage === "places";
  const isResearch = activeStage === "research";
  const isRoute = activeStage === "route";
  // Places AND Research are both living pools: drop a pin, move/rename/delete, add
  // landmarks. The difference is what a click MEANS — choose-for-game vs pick-to-research.
  const canEditPool = canTogglePlaces || isResearch;
  // Map tools (landmarks, drop-a-pin, route line) are available across the pool
  // stages and Route. On Route the drop-pin places the game's START point instead.
  const showMapTools = canEditPool || isRoute;

  // Game start point (Build/Route): a named pin pinned to the top of the list.
  const [startPoint, setStartPoint] = useState(spec?.startPoint ?? null);
  const [editingStart, setEditingStart] = useState(false);
  const dropStartPoint = (lat: number, lng: number) =>
    startPlaces(async () => {
      setPlacesError(null);
      const res = await updateStartPoint(gameId, { coords: [lat, lng] });
      if (res.ok) setStartPoint(res.startPoint);
      else setPlacesError(res.error);
    });
  const renameStartPoint = (name: string) =>
    startPlaces(async () => {
      const res = await updateStartPoint(gameId, { name });
      if (res.ok) setStartPoint(res.startPoint);
      setEditingStart(false);
    });

  // Route ordering: drag-reorder the list (top→bottom = walk order). Preview locally,
  // persist on drop so the order survives a reload.
  const reorderLocal = (orderedIds: string[]) =>
    setPlaces((cur) => {
      const byId = new Map(cur.map((p) => [p.id, p]));
      const next = orderedIds.map((id) => byId.get(id)).filter((p): p is UiPlace => !!p);
      const rest = cur.filter((p) => !orderedIds.includes(p.id));
      return [...next, ...rest];
    });
  const commitOrder = (orderedIds: string[]) =>
    startPlaces(async () => {
      const res = await reorderPlaces(gameId, orderedIds);
      if (res.ok) setPlaces(res.places);
      else setPlacesError(res.error);
    });
  const goStory = () => {
    setActiveStage("story");
    syncUrl("build", "story");
  };
  const goSteps = () => {
    setActiveStage("steps");
    syncUrl("build", "steps");
  };
  const goQa = () => {
    setActivePhase("ship");
    setActiveStage("qa");
    syncUrl("ship", "qa");
  };

  // QA (Ship): the readiness gate over the whole game.
  const runQaAction = () => {
    setPlacesError(null);
    setPendingAction("qa");
    startPlaces(async () => {
      try {
        const res = await runQa(gameId);
        if (res.ok) {
          setQa(res.qa);
          setLiveStatus(res.qa.ready ? "ready" : "qa");
        } else {
          setPlacesError(res.error);
        }
      } finally {
        setPendingAction(null);
      }
    });
  };
  const submitAction = () => {
    setPlacesError(null);
    setPendingAction("submit");
    startPlaces(async () => {
      try {
        const res = await submitForReview(gameId);
        if (res.ok) {
          setLiveStatus("in_review");
          setActiveStage("submit");
          syncUrl("ship", "submit");
        } else {
          setPlacesError(res.error);
        }
      } finally {
        setPendingAction(null);
      }
    });
  };

  // Steps (Build): the Puzzle Designer ↔ Playtester loop drafts + critiques a puzzle per stop.
  const generateStepsAction = () => {
    setPlacesError(null);
    setPendingAction("steps");
    startPlaces(async () => {
      try {
        const res = await generateSteps(gameId);
        if (res.ok) {
          setSteps(res.steps);
          setLiveStatus("steps_review");
        } else {
          setPlacesError(res.error);
        }
      } finally {
        setPendingAction(null);
      }
    });
  };

  // Story (Build): the Narrative Designer drafts a grounded story over the route.
  const draftStory = () => {
    setPlacesError(null);
    setPendingAction("story");
    startPlaces(async () => {
      try {
        const res = await draftNarrative(gameId);
        if (res.ok) {
          setNarrative(res.narrative);
          setLiveStatus("story_review");
        } else {
          setPlacesError(res.error);
        }
      } finally {
        setPendingAction(null);
      }
    });
  };

  // Research selection (which approved places to research next) + per-place progress.
  // Lifted here so the map markers and the Research panel share one source of truth.
  const [researchPicks, setResearchPicks] = useState<Set<string>>(new Set());
  const [researchingIds, setResearchingIds] = useState<Set<string>>(new Set());
  // Ids we've actually run research on this session — lets "Let's build steps" unlock
  // even for places that legitimately returned no facts (so they never trap the gate).
  const [attemptedIds, setAttemptedIds] = useState<Set<string>>(new Set());
  const toggleResearchPick = (id: string) =>
    setResearchPicks((cur) => {
      const next = new Set(cur);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const [buildSetupOpen, setBuildSetupOpen] = useState(false);

  // Selected places in their list order — numbered markers + the route preview line.
  const selectedOrdered = useMemo(() => places.filter((p) => p.selected), [places]);
  // The walk: start point (if any) first, then the places top→bottom.
  const routePoints = useMemo<[number, number][]>(
    () => [...(startPoint ? [startPoint.coords] : []), ...selectedOrdered.map((p) => p.coords)],
    [startPoint, selectedOrdered],
  );
  // 1-based walk position per place (for the numbered route markers).
  const orderById = useMemo(() => new Map(selectedOrdered.map((p, i) => [p.id, i + 1])), [selectedOrdered]);

  // Route preview (orientative): draw a straight line immediately, then snap it to
  // real streets (Mapbox Directions, walking) once the request returns — with on-foot
  // distance/time. Toggleable, since it's only a guide while curating.
  const [showRoute, setShowRoute] = useState(false);
  const [routeGeo, setRouteGeo] = useState<LineFeature | null>(null);
  const [routeInfo, setRouteInfo] = useState<{ distanceM?: number; durationS?: number } | null>(null);
  useEffect(() => {
    const pts = routePoints;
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
  }, [routePoints, showRoute]);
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

  // Pre-scout: there are no places yet, so center the map on the selected city —
  // the creator sees where they'll be working before "Find places". Geocoded once
  // via Mapbox (token is public), stored as [lat, lng] to match our coords.
  const [cityCenter, setCityCenter] = useState<[number, number] | null>(null);
  useEffect(() => {
    const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
    if (!cityName || !token || cityCenter || places.length > 0) return;
    let cancelled = false;
    fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(cityName)}.json?types=place&limit=1&access_token=${token}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        const c = data?.features?.[0]?.center; // Mapbox returns [lng, lat]
        if (!cancelled && Array.isArray(c) && c.length === 2) setCityCenter([c[1], c[0]]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [cityName, cityCenter, places.length]);

  // Move the map to the city center (only meaningful while there are no places).
  const centerOnCity = useCallback(() => {
    if (cityCenter && mapRef.current) {
      mapRef.current.flyTo({ center: [cityCenter[1], cityCenter[0]], zoom: 12, duration: 800 });
    }
  }, [cityCenter]);

  // Once the city resolves (after the map has loaded), recenter — but never fight
  // the places once the Scout has produced them.
  useEffect(() => {
    if (places.length === 0) centerOnCity();
  }, [centerOnCity, places.length]);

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
    if (dropLockRef.current) return; // only one drop per release
    dropLockRef.current = true;
    setAddingPlace(false); // remove the draft pin immediately so it can't fire again
    setDraftCoords(null);
    // On Route, the dropped pin is the game's START point; elsewhere it's a place.
    if (isRoute) {
      dropStartPoint(lat, lng);
      dropLockRef.current = false;
      return;
    }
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
  const runResearch = (ids: string[]) => {
    if (ids.length === 0) return;
    setPlacesError(null);
    setPendingAction("research");
    setResearchingIds(new Set(ids)); // drives the per-place "researching…" state
    startPlaces(async () => {
      try {
        const res = await researchPlaces(gameId, ids);
        if (res.ok) setPlaces(res.places);
        else setPlacesError(res.error);
      } finally {
        setPendingAction(null);
        setResearchingIds(new Set());
        // These places have now been researched (whether or not facts were found) —
        // record them and drop them from the pending picks.
        setAttemptedIds((cur) => new Set([...cur, ...ids]));
        setResearchPicks((cur) => {
          const next = new Set(cur);
          ids.forEach((id) => next.delete(id));
          return next;
        });
      }
    });
  };
  const goBuildSteps = () => {
    setActivePhase("build");
    setActiveStage("route");
    syncUrl("build", "route");
    setBuildSetupOpen(true); // greet the Build phase with its just-in-time form
  };

  const togglePlace = (id: string) =>
    startPlaces(async () => {
      setPlacesError(null);
      const res = await togglePlaceSelected(gameId, id);
      if (res.ok) setPlaces(res.places);
      else setPlacesError(res.error);
    });
  const findMore = () => {
    setPlacesError(null);
    setPlacesNote(null);
    setPendingAction("find");
    startPlaces(async () => {
      try {
        const res = await findMorePlaces(gameId);
        if (res.ok) {
          setPlaces(res.places);
          if (res.addedCount === 0) setPlacesNote("No more new places nearby — try widening the area or drop a pin.");
        } else {
          setPlacesError(res.error);
        }
      } finally {
        setPendingAction(null);
      }
    });
  };
  const approve = () => {
    setPlacesError(null);
    setPendingAction("approve");
    startPlaces(async () => {
      try {
        const res = await approvePlaces(gameId);
        if (res.ok) {
          // Approve keeps ONLY the selected places — mirror that on the client so
          // the Research panel shows the approved pool, not the stale full list.
          setPlaces((cur) => cur.filter((p) => p.selected));
          setLiveStatus("researching"); // advance the stepper/toolbar immediately
          // Switch to Research with plain state — NOT selectStage/router.refresh:
          // router navigation inside this transition would pin `placesBusy` true and
          // leave every busy-gated control (incl. Research) stuck disabled.
          setActivePhase("setup");
          setActiveStage("research");
        } else {
          setPlacesError(res.error);
        }
      } finally {
        setPendingAction(null);
      }
    });
  };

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
          <PhaseToolbar items={toolbarItems} value={phase.id} onValueChange={selectPhase} />
        </div>
        <div className="flex justify-end gap-2">
          {/* Preview / Submit land in Phase 4 */}
          <DeleteGameButton gameId={gameId} title={title} />
        </div>
      </div>

      {/* Stepper: named badges; fulfilled (and preceding lines) in brand color */}
      <div className="mt-5 flex items-center px-4">
        {phase.stages.map((s, i) => {
          const complete = stageDone(s.id, s.statuses);
          const reached = isStageReached(s.statuses, liveStatus) || s.id === activeStage;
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
                title={active ? s.title : reached ? `Go to ${s.title}` : `${s.title} — not reached yet`}
                className={cn(
                  "shrink-0 cursor-pointer rounded-full border px-3.5 py-1 text-xs font-medium transition-colors",
                  // The stage you're ON is always clearly marked; completed stages are
                  // brand-filled; reached-but-elsewhere are legible; unreached are muted.
                  complete
                    ? "border-primary bg-primary text-background"
                    : active
                      ? "border-primary bg-primary/10 text-primary"
                      : reached
                        ? "border-border bg-background text-foreground hover:text-primary"
                        : "border-border bg-background text-border hover:text-foreground",
                  active && "ring-2 ring-primary/30",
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
              status={liveStatus}
              busy={placesBusy}
              finding={pendingAction === "find"}
              approving={pendingAction === "approve"}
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
            <ResearchPanel
              places={places}
              busy={placesBusy}
              researching={pendingAction === "research"}
              error={placesError}
              picked={researchPicks}
              researchingIds={researchingIds}
              attemptedIds={attemptedIds}
              editingId={editingId}
              onTogglePick={toggleResearchPick}
              onResearch={runResearch}
              onBuildSteps={goBuildSteps}
              onStartEdit={setEditingId}
              onSaveName={saveName}
              onDelete={(id) => {
                const pl = places.find((x) => x.id === id);
                setPendingDelete({ id, name: pl?.name ?? "this place" });
              }}
            />
          ) : activeStage === "route" ? (
            <RoutePanel
              places={places}
              startPoint={startPoint}
              busy={placesBusy}
              error={placesError}
              editingStart={editingStart}
              onStartEditStart={() => setEditingStart(true)}
              onRenameStart={renameStartPoint}
              onReorder={reorderLocal}
              onReorderCommit={commitOrder}
              onContinue={goStory}
            />
          ) : activeStage === "story" ? (
            <StoryPanel
              narrative={narrative}
              places={places}
              drafting={pendingAction === "story"}
              busy={placesBusy}
              error={placesError}
              onDraft={draftStory}
              onContinue={goSteps}
            />
          ) : activeStage === "steps" ? (
            <StepsPanel
              steps={steps}
              places={places}
              generating={pendingAction === "steps"}
              busy={placesBusy}
              error={placesError}
              onGenerate={generateStepsAction}
              onContinue={goQa}
            />
          ) : activeStage === "qa" ? (
            <QaPanel
              qa={qa}
              running={pendingAction === "qa"}
              submitting={pendingAction === "submit"}
              busy={placesBusy}
              error={placesError}
              onRun={runQaAction}
              onSubmit={submitAction}
            />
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
            {showMapTools ? (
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
            {showMapTools ? (
              <button
                type="button"
                onClick={addingPlace ? cancelAddPlace : startAddPlace}
                aria-label={isRoute ? "Drop the starting point" : "Drop a new place"}
                title={isRoute ? "Drop a pin to set the game's starting point" : "Drop a pin to add your own place"}
                className={cn(
                  "flex size-8 items-center justify-center rounded-md bg-black shadow-sm transition-all hover:shadow-[0_0_18px_-2px_var(--brand-relic)]",
                  addingPlace ? "text-brand-relic" : "text-white/60 hover:text-white",
                )}
              >
                {isRoute ? <Flag className="size-4" /> : <MapPin className="size-4" />}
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

          {/* Estimated walk for the chosen route (street-snapped on-foot time + distance). */}
          {routeInfo?.durationS != null ? (
            <div className="absolute right-12 top-2 z-30 rounded-md bg-card/90 px-2.5 py-1.5 text-xs font-medium text-foreground shadow-sm backdrop-blur">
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
              {isRoute ? "Drag the pin and release to set the starting point" : "Drag the pin and release to drop a new place"} ·{" "}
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
              if (places.length > 0) fitToPlaces();
              else centerOnCity();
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
              const movable = canEditPool && !p.osmId;
              // Research state (only meaningful on the Research stage).
              const picked = researchPicks.has(p.id);
              const researchingNow = researchingIds.has(p.id);
              const researched = !!p.researched;
              // A click chooses-for-game on Places, or picks-to-research on Research.
              const clickable = canTogglePlaces || (isResearch && !researched && !researchingNow);
              return (
                <Marker
                  key={p.id}
                  longitude={p.coords[1]}
                  latitude={p.coords[0]}
                  anchor="bottom"
                  draggable={movable}
                  onDragEnd={movable ? (e) => handleMovePlace(p.id, e.lngLat.lat, e.lngLat.lng) : undefined}
                  style={{ zIndex: hoveredPlace === p.id ? 1000 : picked || p.selected ? 500 : undefined }}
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
                      ) : isResearch ? (
                        <span className="ml-1.5 opacity-70">
                          {researchingNow ? "· researching…" : researched ? "· researched" : picked ? "· picked — click to unpick" : "· click to research"}
                          {movable ? " · drag to move" : ""}
                        </span>
                      ) : isRoute && orderById.get(p.id) ? (
                        <span className="ml-1.5 opacity-70">· stop {orderById.get(p.id)}</span>
                      ) : null}
                    </div>
                    <span
                      role={clickable ? "button" : undefined}
                      onClick={(e) => {
                        e.stopPropagation();
                        if (canTogglePlaces) {
                          if (!placesBusy) togglePlace(p.id);
                        } else if (isResearch && !researched && !researchingNow) {
                          toggleResearchPick(p.id);
                        }
                      }}
                      className={cn(
                        "relative block origin-bottom drop-shadow-md transition-all",
                        clickable ? "cursor-pointer" : "cursor-default",
                        // Places: dim the unchosen. Research: dim the not-yet-picked.
                        canTogglePlaces && !p.selected ? "opacity-50 hover:opacity-100" : "",
                        isResearch && !researched && !picked && !researchingNow ? "opacity-60 hover:opacity-100" : "",
                        (p.selected && canTogglePlaces) || picked ? "scale-110" : "",
                        researchingNow ? "animate-pulse" : "",
                      )}
                    >
                      <Image
                        src={p.selected ? "/brand/veil-marker.svg" : "/brand/veil-marker-plain.svg"}
                        alt=""
                        width={22}
                        height={30}
                        priority
                      />
                      {/* Research badges: a green check once researched, a brand dot when picked. */}
                      {(isResearch || isRoute) && researched ? (
                        <span className="absolute -right-1 -top-1 flex size-3.5 items-center justify-center rounded-full bg-success text-background ring-2 ring-card">
                          <Check className="size-2.5" />
                        </span>
                      ) : isResearch && picked && !researchingNow ? (
                        <span className="absolute -right-1 -top-1 size-2.5 rounded-full bg-primary ring-2 ring-card" />
                      ) : null}
                      {/* Route order number (the walk sequence). */}
                      {isRoute && orderById.get(p.id) ? (
                        <span className="absolute -left-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full bg-primary text-[10px] font-bold tabular-nums text-primary-foreground ring-2 ring-card">
                          {orderById.get(p.id)}
                        </span>
                      ) : null}
                    </span>
                  </div>
                </Marker>
              );
            })}

            {/* The game's start point (Build): a flag, separate from steps. Persists across
                Build stages; only draggable on Route where it's being shaped. */}
            {startPoint ? (
              <Marker
                longitude={startPoint.coords[1]}
                latitude={startPoint.coords[0]}
                anchor="bottom"
                draggable={isRoute}
                style={{ zIndex: 900 }}
                onDragEnd={isRoute ? (e) => dropStartPoint(e.lngLat.lat, e.lngLat.lng) : undefined}
              >
                <div className="group relative flex flex-col items-center">
                  <div className="pointer-events-none absolute bottom-full z-[1001] mb-1 hidden whitespace-nowrap rounded-md bg-primary px-2 py-1 text-xs font-medium text-primary-foreground shadow-md group-hover:block">
                    {startPoint.name} · start{isRoute ? " · drag to move" : ""}
                  </div>
                  <span className="flex size-7 items-center justify-center rounded-full border-2 border-primary bg-card text-primary shadow-md transition-transform hover:scale-110 active:cursor-grabbing">
                    <Flag className="size-3.5" />
                  </span>
                </div>
              </Marker>
            ) : null}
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
      {/* Just-in-time Build brief — opens when the creator enters the Build phase. */}
      <BuildSetupSheet
        open={buildSetupOpen}
        onOpenChange={setBuildSetupOpen}
        gameId={gameId}
        initial={spec?.build ?? { difficulty: 3, targetDurationMin: 90, tone: "", brandVoice: "" }}
      />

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
  researching,
  error,
  picked,
  researchingIds,
  attemptedIds,
  editingId,
  onTogglePick,
  onResearch,
  onBuildSteps,
  onStartEdit,
  onSaveName,
  onDelete,
}: {
  places: UiPlace[];
  busy: boolean;
  researching: boolean;
  error: string | null;
  picked: Set<string>;
  researchingIds: Set<string>;
  attemptedIds: Set<string>;
  editingId: string | null;
  onTogglePick: (id: string) => void;
  onResearch: (ids: string[]) => void;
  onBuildSteps: () => void;
  onStartEdit: (id: string) => void;
  onSaveName: (id: string, name: string) => void;
  onDelete: (id: string) => void;
}) {
  const done = places.filter((p) => p.researched).length;
  const pendingPicked = places.filter((p) => !p.researched && picked.has(p.id));
  // Unlock the next phase once every place has been researched OR attempted (a place
  // that genuinely returned no facts shouldn't keep the gate shut forever).
  const allDone = places.length > 0 && places.every((p) => p.researched || attemptedIds.has(p.id));

  // Animate the book icon (open ↔ close) while researching.
  const [bookOpen, setBookOpen] = useState(true);
  useEffect(() => {
    if (!researching) return;
    const id = setInterval(() => setBookOpen((v) => !v), 380);
    return () => clearInterval(id);
  }, [researching]);
  const BookIcon = researching ? (bookOpen ? BookOpen : Book) : BookOpen;

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 className="text-lg text-heading">Research</h2>
        <span className="font-[family-name:var(--font-grotesk)] text-xs tabular-nums text-muted-foreground">
          <b className="text-foreground">{done}</b>/{places.length} researched
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {places.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">Approve places first — then pick which to research.</p>
        ) : (
          <ul className="space-y-2">
            {places.map((p) => {
              const researchingNow = researchingIds.has(p.id);
              const isPicked = picked.has(p.id);
              const selectable = !p.researched && !researchingNow;
              const manual = !p.osmId;
              return (
                <li
                  key={p.id}
                  className={cn(
                    "rounded-lg border transition-colors",
                    isPicked && selectable
                      ? "border-primary bg-primary/10"
                      : selectable
                        ? "border-border hover:border-primary/40"
                        : "border-border",
                  )}
                >
                  <div className="flex items-start justify-between gap-2 p-3">
                    <div
                      className={cn("min-w-0 flex-1", selectable ? "cursor-pointer" : "cursor-default")}
                      onClick={() => selectable && onTogglePick(p.id)}
                    >
                      {manual && editingId === p.id ? (
                        <input
                          autoFocus
                          defaultValue={p.name}
                          onClick={(e) => e.stopPropagation()}
                          onFocus={(e) => e.currentTarget.select()}
                          onBlur={(e) => onSaveName(p.id, e.currentTarget.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                            if (e.key === "Escape") onSaveName(p.id, p.name);
                          }}
                          className="w-full bg-transparent text-sm font-medium text-primary outline-none"
                        />
                      ) : (
                        <div className={cn("text-sm font-medium", isPicked && selectable ? "text-primary" : "text-heading")}>{p.name}</div>
                      )}
                      {p.facts && p.facts.length ? (
                        <ul className="mt-1.5 space-y-1">
                          {p.facts.map((f, i) => (
                            <li key={i} className="text-xs leading-snug text-muted-foreground">
                              • {f.text}{" "}
                              {f.sourceUrl ? (
                                <a href={f.sourceUrl} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="text-primary underline-offset-2 hover:underline">
                                  source
                                </a>
                              ) : null}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-1 text-xs text-muted-foreground">
                          {researchingNow
                            ? "Researching real, cited history…"
                            : p.researched
                              ? "No facts found."
                              : isPicked
                                ? "Picked — click Research to run."
                                : "Click to pick for research."}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <ResearchStatus researching={researchingNow} researched={!!p.researched} />
                      {manual ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onStartEdit(p.id)}
                            disabled={busy}
                            title="Rename"
                            aria-label="Rename place"
                            className="text-muted-foreground transition-colors hover:text-primary"
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDelete(p.id)}
                            disabled={busy}
                            title="Remove"
                            aria-label="Remove place"
                            className="text-muted-foreground transition-colors hover:text-destructive"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="shrink-0 border-t border-border px-5 py-3">
        {error ? <p className="mb-2 text-sm text-destructive">{error}</p> : null}
        <p className="mb-2 text-xs text-muted-foreground">
          Add or remove places from the map, then pick which to research — one, a few, or all.
        </p>
        <div className="flex items-center gap-2">
          <Button onClick={() => onResearch(pendingPicked.map((p) => p.id))} disabled={researching || pendingPicked.length === 0}>
            <BookIcon className="size-4" />
            {researching ? "Researching…" : pendingPicked.length > 0 ? `Research ${pendingPicked.length}` : "Research"}
          </Button>
          <Button variant="outline" onClick={onBuildSteps} disabled={researching || !allDone}>
            Let&rsquo;s build steps
          </Button>
        </div>
      </div>
    </>
  );
}

/** Per-place research status chip: nothing until it's in flight, then a spinner, then a check. */
function ResearchStatus({ researching, researched }: { researching: boolean; researched: boolean }) {
  if (researching) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary">
        <RefreshCw className="size-3 animate-spin" /> researching…
      </span>
    );
  }
  if (researched) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-success/15 px-2 py-0.5 text-[11px] font-medium text-success">
        <Check className="size-3" /> researched
      </span>
    );
  }
  return null;
}

function RoutePanel({
  places,
  startPoint,
  busy,
  error,
  editingStart,
  onStartEditStart,
  onRenameStart,
  onReorder,
  onReorderCommit,
  onContinue,
}: {
  places: UiPlace[];
  startPoint: { coords: [number, number]; name: string } | null;
  busy: boolean;
  error: string | null;
  editingStart: boolean;
  onStartEditStart: () => void;
  onRenameStart: (name: string) => void;
  onReorder: (orderedIds: string[]) => void;
  onReorderCommit: (orderedIds: string[]) => void;
  onContinue: () => void;
}) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const [dragId, setDragId] = useState<string | null>(null);
  const toggleOpen = (id: string) =>
    setOpenIds((cur) => {
      const next = new Set(cur);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const ids = places.map((p) => p.id);
  const dragOver = (overId: string) => {
    if (!dragId || dragId === overId) return;
    const from = ids.indexOf(dragId);
    const to = ids.indexOf(overId);
    if (from < 0 || to < 0) return;
    const next = [...ids];
    next.splice(from, 1);
    next.splice(to, 0, dragId);
    onReorder(next);
  };

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="text-lg text-heading">Route</h2>
          <p className="text-xs text-muted-foreground">Drag to set the walking order.</p>
        </div>
        <span className="font-[family-name:var(--font-grotesk)] text-xs tabular-nums text-muted-foreground">
          <b className="text-foreground">{places.length}</b> {places.length === 1 ? "stop" : "stops"}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {/* Start point — pinned to the top, name-editable, moved by dragging its map flag. */}
        <div className="mb-2 flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/5 p-3">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-primary text-primary">
            <Flag className="size-3" />
          </span>
          <div className="min-w-0 flex-1">
            {startPoint ? (
              editingStart ? (
                <input
                  autoFocus
                  defaultValue={startPoint.name}
                  onFocus={(e) => e.currentTarget.select()}
                  onBlur={(e) => onRenameStart(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") onRenameStart(startPoint.name);
                  }}
                  className="w-full bg-transparent text-sm font-medium text-primary outline-none"
                />
              ) : (
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-sm font-medium text-heading">{startPoint.name}</span>
                  <span className="rounded-full bg-primary/15 px-1.5 text-[10px] font-medium text-primary">start</span>
                </div>
              )
            ) : (
              <span className="text-sm text-muted-foreground">No starting point — drop the flag on the map.</span>
            )}
            {startPoint ? (
              <p className="text-[11px] text-muted-foreground">
                {startPoint.coords[0].toFixed(5)}, {startPoint.coords[1].toFixed(5)} · drag the flag to move
              </p>
            ) : null}
          </div>
          {startPoint && !editingStart ? (
            <button
              type="button"
              onClick={onStartEditStart}
              disabled={busy}
              title="Rename start point"
              aria-label="Rename start point"
              className="text-muted-foreground transition-colors hover:text-primary"
            >
              <Pencil className="size-3.5" />
            </button>
          ) : null}
        </div>

        {places.length === 0 ? (
          <p className="p-3 text-sm text-muted-foreground">No places yet — go back to Research.</p>
        ) : (
          <ul className="space-y-2">
            {places.map((p, i) => {
              const open = openIds.has(p.id);
              const dragging = dragId === p.id;
              return (
                <li
                  key={p.id}
                  draggable
                  onDragStart={(e) => {
                    setDragId(p.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    dragOver(p.id);
                  }}
                  onDragEnd={() => {
                    if (dragId) onReorderCommit(places.map((x) => x.id));
                    setDragId(null);
                  }}
                  className={cn(
                    "overflow-hidden rounded-lg border bg-card transition-colors",
                    dragging ? "border-primary opacity-60" : "border-border hover:border-primary/40",
                  )}
                >
                  <div className="flex items-center gap-1">
                    <span className="flex cursor-grab items-center pl-2 text-muted-foreground active:cursor-grabbing" title="Drag to reorder">
                      <GripVertical className="size-4" />
                    </span>
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold tabular-nums text-primary-foreground">
                      {i + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleOpen(p.id)}
                      className="flex flex-1 items-center justify-between gap-2 px-2 py-2.5 text-left"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-heading">{p.name}</span>
                        {p.researched ? <span className="inline-flex size-1.5 shrink-0 rounded-full bg-success" title="Researched" /> : null}
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {p.category ? <span className="text-[11px] capitalize text-muted-foreground">{p.category}</span> : null}
                        {open ? <ChevronDown className="size-4 text-muted-foreground" /> : <ChevronRight className="size-4 text-muted-foreground" />}
                      </span>
                    </button>
                  </div>
                  {open ? (
                    <div className="border-t border-border px-3 py-2.5">
                      {p.facts && p.facts.length ? (
                        <ul className="space-y-1.5">
                          {p.facts.map((f, fi) => (
                            <li key={fi} className="text-xs leading-snug text-muted-foreground">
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
                        <p className="text-xs text-muted-foreground">No researched facts for this place yet.</p>
                      )}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="shrink-0 border-t border-border px-5 py-3">
        {error ? <p className="mb-2 text-sm text-destructive">{error}</p> : null}
        <div className="flex items-center gap-2">
          <Button onClick={onContinue} disabled={busy || places.length < 2}>
            <Route className="size-4" /> Continue to story
          </Button>
        </div>
      </div>
    </>
  );
}

function StoryPanel({
  narrative,
  places,
  drafting,
  busy,
  error,
  onDraft,
  onContinue,
}: {
  narrative: Narrative | null;
  places: UiPlace[];
  drafting: boolean;
  busy: boolean;
  error: string | null;
  onDraft: () => void;
  onContinue: () => void;
}) {
  const nameById = new Map(places.map((p) => [p.id, p.name]));
  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 className="text-lg text-heading">Story</h2>
        {narrative ? (
          <span className="font-[family-name:var(--font-grotesk)] text-xs tabular-nums text-muted-foreground">
            <b className="text-foreground">{narrative.beats.length}</b> beats
          </span>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {!narrative ? (
          <div className="flex flex-col items-start gap-3 p-2">
            <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <BookOpen className="size-5" />
            </div>
            <p className="text-sm text-muted-foreground">
              The Narrative Designer will weave a single, grounded story across your {places.length} stops — a title, a
              logline, and one story beat per place, drawn only from the researched facts. You stay the author: regenerate
              until it fits.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h3 className="font-serif text-xl text-heading">{narrative.title}</h3>
              <p className="mt-1 text-sm italic text-muted-foreground">{narrative.logline}</p>
            </div>
            <p className="text-sm leading-relaxed text-foreground/90">{narrative.synopsis}</p>
            {narrative.themeTags.length ? (
              <div className="flex flex-wrap gap-1.5">
                {narrative.themeTags.map((t) => (
                  <span key={t} className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
                    {t}
                  </span>
                ))}
              </div>
            ) : null}
            <div className="space-y-2 border-t border-border pt-3">
              {narrative.beats.map((b, i) => (
                <div key={b.placeId} className="rounded-lg border border-border p-3">
                  <div className="flex items-center gap-2">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold tabular-nums text-primary-foreground">
                      {i + 1}
                    </span>
                    <span className="truncate text-sm font-medium text-heading">{nameById.get(b.placeId) ?? "Unknown stop"}</span>
                  </div>
                  <p className="mt-1.5 text-sm leading-snug text-foreground/90">{b.beat}</p>
                  {b.reveal ? <p className="mt-1 text-xs text-primary">Reveal: {b.reveal}</p> : null}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border px-5 py-3">
        {error ? <p className="mb-2 text-sm text-destructive">{error}</p> : null}
        <div className="flex items-center gap-2">
          <Button onClick={onDraft} disabled={busy || places.length === 0}>
            <BookOpen className="size-4" />
            {drafting ? "Drafting…" : narrative ? "Regenerate" : "Draft story"}
          </Button>
          {narrative ? (
            <Button variant="outline" onClick={onContinue} disabled={busy}>
              Continue to steps
            </Button>
          ) : null}
        </div>
      </div>
    </>
  );
}

function StepsPanel({
  steps,
  places,
  generating,
  busy,
  error,
  onGenerate,
  onContinue,
}: {
  steps: GameStep[] | null;
  places: UiPlace[];
  generating: boolean;
  busy: boolean;
  error: string | null;
  onGenerate: () => void;
  onContinue: () => void;
}) {
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const toggleOpen = (id: string) =>
    setOpenIds((cur) => {
      const next = new Set(cur);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  const nameById = new Map(places.map((p) => [p.id, p.name]));
  const list = steps ?? [];
  const passing = list.filter((s) => s.playtest?.solvable).length;

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 className="text-lg text-heading">Steps</h2>
        {list.length ? (
          <span className="font-[family-name:var(--font-grotesk)] text-xs tabular-nums text-muted-foreground">
            <b className="text-foreground">{passing}</b>/{list.length} playtested
          </span>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {list.length === 0 ? (
          <div className="flex flex-col items-start gap-3 p-2">
            <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Route className="size-5" />
            </div>
            <p className="text-sm text-muted-foreground">
              The Puzzle Designer writes one location puzzle per stop from the verified facts and story beat — then a
              Playtester tries to solve each one and it&rsquo;s revised until it&rsquo;s fair and unambiguous. This runs
              the critic loop, so it can take a minute.
            </p>
          </div>
        ) : (
          <ul className="space-y-2">
            {list.map((s, i) => {
              const open = openIds.has(s.id);
              const pt = s.playtest;
              const ok = pt?.solvable && (pt?.ambiguity ?? 1) <= 0.4;
              return (
                <li key={s.id} className="overflow-hidden rounded-lg border border-border bg-card">
                  <button
                    type="button"
                    onClick={() => toggleOpen(s.id)}
                    className="flex w-full items-center gap-2 px-3 py-2.5 text-left"
                  >
                    <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold tabular-nums text-primary-foreground">
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-heading">{nameById.get(s.placeId) ?? "Unknown stop"}</span>
                    <span
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
                        ok ? "bg-success/15 text-success" : "bg-warning/15 text-warning",
                      )}
                    >
                      {ok ? <Check className="size-3" /> : null}
                      {ok ? "playtested" : "needs review"}
                    </span>
                    {open ? <ChevronDown className="size-4 text-muted-foreground" /> : <ChevronRight className="size-4 text-muted-foreground" />}
                  </button>
                  {open ? (
                    <div className="space-y-2.5 border-t border-border px-3 py-3 text-sm">
                      <p className="leading-snug text-foreground/90">{s.clue}</p>
                      <p className="text-xs">
                        <span className="text-muted-foreground">Answer: </span>
                        <span className="font-medium text-heading">{s.answer}</span>
                        {s.acceptedAnswers.length ? <span className="text-muted-foreground"> · also: {s.acceptedAnswers.join(", ")}</span> : null}
                      </p>
                      {s.hints.length ? (
                        <div className="text-xs">
                          <span className="text-muted-foreground">Hints:</span>
                          <ol className="ml-4 list-decimal space-y-0.5">
                            {s.hints.map((h, hi) => (
                              <li key={hi} className="text-muted-foreground">{h}</li>
                            ))}
                          </ol>
                        </div>
                      ) : null}
                      {pt ? (
                        <div className="rounded-md bg-muted/40 px-2.5 py-2 text-[11px] text-muted-foreground">
                          Playtest · difficulty {pt.difficulty} · ambiguity {pt.ambiguity.toFixed(2)} · {pt.iterations} {pt.iterations === 1 ? "pass" : "passes"}
                          {pt.notes.length ? <span className="block">{pt.notes.join(" ")}</span> : null}
                        </div>
                      ) : null}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="shrink-0 border-t border-border px-5 py-3">
        {error ? <p className="mb-2 text-sm text-destructive">{error}</p> : null}
        <div className="flex items-center gap-2">
          <Button onClick={onGenerate} disabled={busy || places.length === 0}>
            <RefreshCw className={cn("size-4", generating && "animate-spin")} />
            {generating ? "Designing & playtesting…" : list.length ? "Regenerate" : "Generate puzzles"}
          </Button>
          {list.length ? (
            <Button variant="outline" onClick={onContinue} disabled={busy}>
              Continue to QA
            </Button>
          ) : null}
        </div>
      </div>
    </>
  );
}

function QaPanel({
  qa,
  running,
  submitting,
  busy,
  error,
  onRun,
  onSubmit,
}: {
  qa: QaReport | null;
  running: boolean;
  submitting: boolean;
  busy: boolean;
  error: string | null;
  onRun: () => void;
  onSubmit: () => void;
}) {
  const tone = (s: "pass" | "warn" | "fail") =>
    s === "pass" ? "bg-success" : s === "warn" ? "bg-warning" : "bg-destructive";

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-4">
        <h2 className="text-lg text-heading">Readiness</h2>
        {qa ? (
          <span className="font-[family-name:var(--font-grotesk)] text-xs tabular-nums text-muted-foreground">
            <b className="text-foreground">{qa.readiness}</b>/100
          </span>
        ) : null}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-4">
        {!qa ? (
          <div className="flex flex-col items-start gap-3 p-2">
            <div className="flex size-10 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Check className="size-5" />
            </div>
            <p className="text-sm text-muted-foreground">
              The final gate. It checks every stop has a playtested puzzle, the places are researched, and the story and
              clues are safe, age-appropriate, and coherent — then gives a readiness score. Anything blocking must be
              fixed before you can submit for review.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            <div
              className={cn(
                "rounded-lg border px-4 py-3",
                qa.ready ? "border-success/40 bg-success/10" : "border-warning/40 bg-warning/10",
              )}
            >
              <p className={cn("text-sm font-medium", qa.ready ? "text-success" : "text-warning")}>
                {qa.ready ? "Ready to submit" : `Not ready — ${qa.blockingIssues.length} blocking issue${qa.blockingIssues.length === 1 ? "" : "s"}`}
              </p>
            </div>

            <ul className="space-y-2">
              {qa.checks.map((c) => (
                <li key={c.key} className="flex items-start gap-2.5">
                  <span className={cn("mt-1 size-2 shrink-0 rounded-full", tone(c.status))} />
                  <div className="min-w-0">
                    <span className="text-sm text-heading">{c.label}</span>
                    {c.detail ? <span className="block text-xs text-muted-foreground">{c.detail}</span> : null}
                  </div>
                </li>
              ))}
            </ul>

            {qa.blockingIssues.length ? (
              <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                <p className="mb-1 text-xs font-medium text-destructive">Must fix before submitting</p>
                <ul className="ml-4 list-disc space-y-0.5">
                  {qa.blockingIssues.map((b, i) => (
                    <li key={i} className="text-xs text-destructive">{b}</li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-border px-5 py-3">
        {error ? <p className="mb-2 text-sm text-destructive">{error}</p> : null}
        <div className="flex items-center gap-2">
          <Button onClick={onRun} disabled={busy}>
            <RefreshCw className={cn("size-4", running && "animate-spin")} />
            {running ? "Reviewing…" : qa ? "Re-run check" : "Run readiness check"}
          </Button>
          {qa?.ready ? (
            <Button variant="outline" onClick={onSubmit} disabled={busy}>
              {submitting ? "Submitting…" : "Submit for review"}
            </Button>
          ) : null}
        </div>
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
  finding,
  approving,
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
  finding: boolean;
  approving: boolean;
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
            <Check className="size-4" /> {approving ? "Working…" : "Approve selected"}
          </Button>
          <Button variant={places.length === 0 ? "default" : "outline"} onClick={onFindMore} disabled={busy}>
            <RefreshCw className={cn("size-4", finding && "animate-spin")} />
            {finding ? "Finding…" : places.length === 0 ? "Find places" : "Find more"}
          </Button>
        </div>
      </div>
    </>
  );
}
