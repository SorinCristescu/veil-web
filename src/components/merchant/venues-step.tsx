"use client";

import { useMemo, useState, useTransition } from "react";
import { Marker, Source, Layer } from "react-map-gl/mapbox";
import Image from "next/image";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { MapCanvas } from "@/components/map/MapCanvas";
import { circlePolygon } from "@/components/map/geo";
import { addVenueAction, updateVenueAction, removeVenueAction } from "@/app/(merchant)/merchant/actions";
import type { WizardVenue } from "./wizard-types";

const BRAND = "#d9ac55";
const BUCHAREST: [number, number] = [44.4268, 26.1025];

export function VenuesStep({
  venues,
  onVenuesChange,
  onBack,
  onContinue,
}: {
  venues: WizardVenue[];
  onVenuesChange: (v: WizardVenue[]) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  const [activeId, setActiveId] = useState<string | null>(venues[0]?.id ?? null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const active = venues.find((v) => v.id === activeId) ?? null;
  const center = active?.coords ?? venues[0]?.coords ?? BUCHAREST;

  const ring = useMemo(
    () => (active ? circlePolygon(active.coords, active.radiusM) : null),
    [active],
  );

  const addAt = (coords: [number, number]) =>
    start(async () => {
      setError(null);
      const res = await addVenueAction({ name: "New venue", lat: coords[0], lng: coords[1], radiusM: 120 });
      if (!res.ok) return setError(res.error);
      onVenuesChange(toWizard(res.venues));
      setActiveId(res.venues[res.venues.length - 1]?.id ?? null);
    });

  const patchActive = (patch: Partial<WizardVenue>) => {
    if (!active) return;
    setError(null);
    // optimistic local update
    onVenuesChange(venues.map((v) => (v.id === active.id ? { ...v, ...patch } : v)));
    start(async () => {
      const res = await updateVenueAction(active.id, {
        name: patch.name,
        address: patch.address,
        lat: patch.coords?.[0],
        lng: patch.coords?.[1],
        radiusM: patch.radiusM,
        category: patch.category,
        blurb: patch.blurb,
        languages: patch.languages,
      });
      if (!res.ok) setError(res.error);
      else onVenuesChange(toWizard(res.venues));
    });
  };

  const remove = (id: string) =>
    start(async () => {
      setError(null);
      const res = await removeVenueAction(id);
      if (!res.ok) return setError(res.error);
      onVenuesChange(toWizard(res.venues));
      if (activeId === id) setActiveId(res.venues[0]?.id ?? null);
    });

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_2fr]">
      {/* Left: venue list + active editor */}
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h3 className="text-lg text-heading">Venues</h3>
          <Button size="sm" variant="outline" onClick={() => addAt(center)} disabled={pending}>
            <Plus className="size-4" /> Add venue
          </Button>
        </div>

        <ul className="space-y-1.5">
          {venues.map((v) => (
            <li
              key={v.id}
              className={`flex items-center justify-between rounded-md border px-3 py-2 ${v.id === activeId ? "border-primary bg-primary/10" : "border-border"}`}
            >
              <button type="button" className="flex-1 truncate text-left text-sm" onClick={() => setActiveId(v.id)}>
                {v.name || "Untitled venue"}
              </button>
              <button type="button" onClick={() => remove(v.id)} disabled={pending} aria-label="Remove venue" className="text-muted-foreground hover:text-destructive">
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
          {venues.length === 0 ? <li className="text-sm text-muted-foreground">No venues yet — click a point on the map or "Add venue".</li> : null}
        </ul>

        {active ? (
          <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3">
            <Field label="Venue name *"><Input value={active.name} onChange={(e) => patchActive({ name: e.target.value })} /></Field>
            <Field label="Address"><Input value={active.address} onChange={(e) => patchActive({ address: e.target.value })} placeholder="Str. Lipscani 55" /></Field>
            <Field label="Category"><Input value={active.category} onChange={(e) => patchActive({ category: e.target.value })} placeholder="café, bookshop…" /></Field>
            <Field label={`Radius · ${active.radiusM}m`}>
              <Slider
                min={30}
                max={500}
                step={10}
                value={[active.radiusM]}
                onValueChange={([r]) =>
                  onVenuesChange(venues.map((v) => (v.id === activeId ? { ...v, radiusM: r } : v)))
                }
                onValueCommit={([r]) => patchActive({ radiusM: r })}
                className="py-2.5"
              />
            </Field>
            <Field label="Blurb"><Input value={active.blurb} onChange={(e) => patchActive({ blurb: e.target.value })} placeholder="A line players will see" /></Field>
          </div>
        ) : null}

        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        <div className="flex gap-2">
          <Button variant="outline" onClick={onBack} disabled={pending}>Back</Button>
          <Button onClick={onContinue} disabled={pending || venues.length === 0}>Continue</Button>
        </div>
      </div>

      {/* Right: map — click to place; drag the active pin to move it */}
      <div className="relative min-h-[420px] overflow-hidden rounded-lg border border-border">
        <MapCanvas
          initialViewState={{ longitude: center[1], latitude: center[0], zoom: 13 }}
          style={{ width: "100%", height: "100%", minHeight: 420 }}
          onClick={(e) => addAt([e.lngLat.lat, e.lngLat.lng])}
        >
          {ring ? (
            <Source id="venue-ring" type="geojson" data={ring}>
              <Layer id="venue-ring-fill" type="fill" paint={{ "fill-color": BRAND, "fill-opacity": 0.08 }} />
              <Layer id="venue-ring-line" type="line" paint={{ "line-color": BRAND, "line-width": 1.5, "line-dasharray": [2, 2] }} />
            </Source>
          ) : null}
          {venues.map((v) => (
            <Marker
              key={v.id}
              longitude={v.coords[1]}
              latitude={v.coords[0]}
              anchor="bottom"
              draggable={v.id === activeId}
              onDragEnd={(e) => patchActive({ coords: [e.lngLat.lat, e.lngLat.lng] })}
            >
              <button type="button" onClick={() => setActiveId(v.id)} className={v.id === activeId ? "scale-110" : "opacity-70"}>
                <Image src="/brand/veil-marker.svg" alt="" width={22} height={30} priority />
              </button>
            </Marker>
          ))}
        </MapCanvas>
      </div>
    </div>
  );
}

function toWizard(rows: Array<{ id: string; name: string; address: string | null; lat: number; lng: number; radiusM: number; category: string | null; blurb: string | null; languages: string[] }>): WizardVenue[] {
  return rows.map((v) => ({
    id: v.id, name: v.name, address: v.address ?? "", coords: [v.lat, v.lng], radiusM: v.radiusM,
    category: v.category ?? "", blurb: v.blurb ?? "", languages: v.languages,
  }));
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}
