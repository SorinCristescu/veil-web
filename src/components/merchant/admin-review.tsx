"use client";

import { useState, useTransition, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Marker, Source, Layer } from "react-map-gl/mapbox";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MapCanvas } from "@/components/map/MapCanvas";
import { circlePolygon, boundsOf } from "@/components/map/geo";
import { approveAction, rejectAction } from "@/app/(admin)/admin/merchants/actions";

const BRAND = "#d9ac55";
type V = { id: string; name: string; address: string | null; coords: [number, number]; radiusM: number };

export function AdminReview({ merchantId, vatId, contactPhone, venues }: {
  merchantId: string;
  vatId: string | null;
  contactPhone: string | null;
  venues: V[];
}) {
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [rejecting, setRejecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const center = venues[0]?.coords ?? [44.4268, 26.1025];

  const rings = useMemo(() => venues.map((v) => ({ id: v.id, ring: circlePolygon(v.coords, v.radiusM) })), [venues]);

  const approve = () => start(async () => {
    setError(null);
    const res = await approveAction(merchantId);
    if (res.ok) router.push("/admin/merchants");
    else setError(res.error);
  });
  const reject = () => start(async () => {
    setError(null);
    const res = await rejectAction(merchantId, reason);
    if (res.ok) router.push("/admin/merchants");
    else setError(res.error);
  });

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_2fr]">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">VAT: {vatId || "—"} · Phone: {contactPhone || "—"}</p>
        <ul className="space-y-1.5 text-sm">
          {venues.map((v) => (
            <li key={v.id} className="rounded-md border border-border px-3 py-2">
              <div className="font-medium text-heading">{v.name}</div>
              <div className="text-xs text-muted-foreground">{v.address || "no address"} · {v.radiusM}m</div>
            </li>
          ))}
        </ul>
        {error ? <p className="text-sm text-destructive">{error}</p> : null}
        {rejecting ? (
          <div className="flex flex-col gap-2">
            <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason for rejection" />
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setRejecting(false)} disabled={pending}>Cancel</Button>
              <Button variant="destructive" onClick={reject} disabled={pending || !reason.trim()}>Confirm reject</Button>
            </div>
          </div>
        ) : (
          <div className="flex gap-2">
            <Button onClick={approve} disabled={pending}>Approve</Button>
            <Button variant="outline" onClick={() => setRejecting(true)} disabled={pending}>Reject</Button>
          </div>
        )}
      </div>

      <div className="relative min-h-[420px] overflow-hidden rounded-lg border border-border">
        <MapCanvas
          initialViewState={{ longitude: center[1], latitude: center[0], zoom: 12 }}
          style={{ width: "100%", height: "100%", minHeight: 420 }}
          onLoad={(e) => {
            const b = boundsOf(venues.map((v) => v.coords));
            if (b) (e.target as unknown as { fitBounds: (b: unknown, o?: unknown) => void }).fitBounds(b, { padding: 60, maxZoom: 15 });
          }}
        >
          {rings.map(({ id, ring }) => (
            <Source key={id} id={`ring-${id}`} type="geojson" data={ring}>
              <Layer id={`ring-fill-${id}`} type="fill" paint={{ "fill-color": BRAND, "fill-opacity": 0.08 }} />
              <Layer id={`ring-line-${id}`} type="line" paint={{ "line-color": BRAND, "line-width": 1.5 }} />
            </Source>
          ))}
          {venues.map((v) => (
            <Marker key={v.id} longitude={v.coords[1]} latitude={v.coords[0]} anchor="center">
              <span className="block size-3 rounded-full border-2 border-white" style={{ background: BRAND }} />
            </Marker>
          ))}
        </MapCanvas>
      </div>
    </div>
  );
}
