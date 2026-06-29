"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveStepAction } from "@/app/(studio)/studio/games/actions";
import type { UpdateStepPatch } from "@/server/authoring/steps";
import { cn } from "@/lib/utils";

export type Pin = { n: number; x: number; y: number };
export type CompletionRule = "location_only" | "qr" | "photo";

export type StepEditorInitial = {
  stepId?: string;
  stepNumber: number;
  riddle: string;
  rule: CompletionRule;
  radius: number;
  qrCode?: string;
  merchantOffer: boolean;
  arCharacter: boolean;
  /** Real geo coordinates, when editing a persisted step. */
  geo?: { lat: number; lng: number };
  pins: Pin[];
  /** Index in `pins` of the step being edited (geofence anchor). */
  activeIndex: number;
};

const grotesk = "font-[family-name:var(--font-grotesk)]";

// Deterministic street grid for the editor map backdrop.
const STREET_PATHS: string[] = (() => {
  const out: string[] = [];
  for (let i = 0; i < 9; i++) out.push(`M0 ${30 + i * 46} L800 ${20 + i * 46}`);
  for (let i = 0; i < 11; i++) out.push(`M${40 + i * 76} 0 L${60 + i * 76} 400`);
  return out;
})();

function radiusToPx(meters: number) {
  return 60 + (meters - 15) * 2.2;
}

export function StepEditorCanvas({ initial, canSave }: { initial: StepEditorInitial; canSave: boolean }) {
  const mapRef = React.useRef<HTMLDivElement>(null);
  const [pins, setPins] = React.useState<Pin[]>(initial.pins);
  const [riddle, setRiddle] = React.useState(initial.riddle);
  const [rule, setRule] = React.useState<CompletionRule>(initial.rule);
  const [radius, setRadius] = React.useState(initial.radius);
  const [qrCode, setQrCode] = React.useState(initial.qrCode ?? "");
  const [merchantOffer, setMerchantOffer] = React.useState(initial.merchantOffer);
  const [arCharacter, setArCharacter] = React.useState(initial.arCharacter);
  const [saving, setSaving] = React.useState(false);
  const dragRef = React.useRef<number | null>(null);

  const active = pins[initial.activeIndex];

  React.useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const idx = dragRef.current;
      const map = mapRef.current;
      if (idx === null || !map) return;
      const r = map.getBoundingClientRect();
      const x = Math.max(4, Math.min(96, ((e.clientX - r.left) / r.width) * 100));
      const y = Math.max(8, Math.min(96, ((e.clientY - r.top) / r.height) * 100));
      setPins((prev) => prev.map((p, i) => (i === idx ? { ...p, x, y } : p)));
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  function buildAnswerSpec(): UpdateStepPatch["answerSpec"] {
    if (rule === "qr") return { type: "qr", code: qrCode || "VEIL-QR" };
    if (rule === "photo") return { type: "photo" };
    return { type: "location_only" };
  }

  async function onSave() {
    if (!canSave || !initial.stepId) {
      toast.info("Preview mode — connect a draft game to save edits.");
      return;
    }
    setSaving(true);
    const patch: UpdateStepPatch = {
      narrative: riddle,
      answerSpec: buildAnswerSpec(),
      ...(initial.geo ? { geofence: { lat: initial.geo.lat, lng: initial.geo.lng, radiusM: radius } } : {}),
    };
    const res = await saveStepAction(initial.stepId, patch);
    setSaving(false);
    if (res.ok) toast.success("Step saved.");
    else toast.error(res.error);
  }

  const px = radiusToPx(radius);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px]">
      {/* map */}
      <div
        ref={mapRef}
        className="relative min-h-[260px] border-b border-border bg-[linear-gradient(135deg,#0c0e1a,#10122a)] lg:border-b-0 lg:border-r"
      >
        <svg viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full text-white">
          {STREET_PATHS.map((d, i) => (
            <path key={i} d={d} stroke="currentColor" strokeWidth={1} opacity={0.18} />
          ))}
          <path d="M60 380 L520 30" stroke="currentColor" strokeWidth={2} opacity={0.28} />
        </svg>

        {/* geofence follows the active step pin */}
        <div
          className="pointer-events-none absolute rounded-full border-[1.5px] border-dashed"
          style={{
            left: `${active.x}%`,
            top: `${active.y}%`,
            width: px,
            height: px,
            transform: "translate(-50%, -50%)",
            borderColor: "color-mix(in srgb, var(--brand-relic) 60%, transparent)",
            background: "color-mix(in srgb, var(--brand-relic) 8%, transparent)",
          }}
        />

        {pins.map((p, i) => (
          <div
            key={p.n}
            onPointerDown={() => {
              dragRef.current = i;
            }}
            className="absolute z-[3] cursor-grab touch-none active:cursor-grabbing"
            style={{ left: `${p.x}%`, top: `${p.y}%`, transform: "translate(-50%, -100%)" }}
          >
            <svg viewBox="0 0 26 33" className="size-[33px] drop-shadow-[0_4px_6px_rgba(0,0,0,0.5)]">
              <path
                d="M13 1C7 1 2.5 5.4 2.5 11 2.5 19 13 32 13 32s10.5-13 10.5-21C23.5 5.4 19 1 13 1z"
                fill="#D9AC55"
                stroke="#0A0B14"
                strokeWidth="1.1"
              />
            </svg>
            <span className={cn(grotesk, "absolute left-1/2 top-[5px] -translate-x-1/2 text-[0.6rem] font-bold text-[#0A0B14]")}>
              {p.n}
            </span>
          </div>
        ))}
      </div>

      {/* form */}
      <div className="space-y-3.5 p-[18px]">
        <div>
          <Label className={cn(grotesk, "text-xs uppercase tracking-wide text-muted-foreground")}>Step {initial.stepNumber} · riddle</Label>
          <Textarea value={riddle} onChange={(e) => setRiddle(e.target.value)} className="mt-1.5 min-h-16" />
        </div>

        <div>
          <Label className={cn(grotesk, "text-xs uppercase tracking-wide text-muted-foreground")}>Completion rule</Label>
          <Select value={rule} onValueChange={(v) => setRule(v as CompletionRule)}>
            <SelectTrigger className="mt-1.5 w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="location_only">Stand in the geofence</SelectItem>
              <SelectItem value="qr">Scan a QR at the spot</SelectItem>
              <SelectItem value="photo">Take a photo to match</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {rule === "qr" ? (
          <div>
            <Label className={cn(grotesk, "text-xs uppercase tracking-wide text-muted-foreground")}>QR code</Label>
            <Input value={qrCode} onChange={(e) => setQrCode(e.target.value)} placeholder="VEIL-QR-…" className="mt-1.5" />
          </div>
        ) : null}

        <div>
          <Label className={cn(grotesk, "text-xs uppercase tracking-wide text-muted-foreground")}>Geofence radius</Label>
          <div className="mt-1.5 flex items-center gap-2.5">
            <Slider min={15} max={60} step={1} value={[radius]} onValueChange={([v]) => setRadius(v)} className="flex-1" />
            <span className={cn(grotesk, "min-w-[54px] text-right text-sm font-semibold text-heading")}>{radius} m</span>
          </div>
          <div className={cn(grotesk, "mt-1.5 text-xs text-muted-foreground")}>20–30 m absorbs GPS error in the old city.</div>
        </div>

        <div className={cn(grotesk, "flex items-center justify-between border-t border-border py-2.5 text-sm")}>
          <span>Merchant offer on this step</span>
          <Switch checked={merchantOffer} onCheckedChange={setMerchantOffer} />
        </div>
        <div className={cn(grotesk, "flex items-center justify-between border-t border-border py-2.5 text-sm")}>
          <span>AR character</span>
          <Switch checked={arCharacter} onCheckedChange={setArCharacter} />
        </div>

        <Button onClick={onSave} disabled={saving} className="w-full">
          {saving ? "Saving…" : "Save step"}
        </Button>
      </div>
    </div>
  );
}
