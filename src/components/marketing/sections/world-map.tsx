"use client";

import * as React from "react";
import { useLanguage, useT } from "@/components/language-provider";

type Pin = { x: number; y: number; en: [string, string]; ro: [string, string] };

const PINS: Pin[] = [
  { x: 46, y: 52, en: ["The Lion's Gate", "Curtea Veche · 5 steps · Hard · 240 m"], ro: ["Poarta Leului", "Curtea Veche · 5 pași · Greu · 240 m"] },
  { x: 62, y: 40, en: ["Whispers of 1724", "Stavropoleos · 4 steps · Medium · 180 m"], ro: ["Șoapte din 1724", "Stavropoleos · 4 pași · Mediu · 180 m"] },
  { x: 33, y: 64, en: ["The Bank That Watched", "CEC Palace · 6 steps · Hard · 320 m"], ro: ["Banca Care Privea", "Palatul CEC · 6 pași · Greu · 320 m"] },
  { x: 74, y: 58, en: ["Manuc's Bargain", "Hanul lui Manuc · 5 steps · Medium · 210 m"], ro: ["Târgul lui Manuc", "Hanul lui Manuc · 5 pași · Mediu · 210 m"] },
  { x: 55, y: 24, en: ["The Glass Arcade", "Pasajul Macca · 3 steps · Easy · 120 m"], ro: ["Pasajul de Sticlă", "Pasajul Macca · 3 pași · Ușor · 120 m"] },
  { x: 84, y: 34, en: ["North of the Arch", "Arcul de Triumf · 7 steps · Hard · 400 m"], ro: ["La Nord de Arc", "Arcul de Triumf · 7 pași · Greu · 400 m"] },
];

const BLVDS = ["M80 600 L820 30", "M1120 560 L360 40", "M-20 250 L1220 215", "M-20 400 L1220 360", "M520 -20 L600 660", "M860 -20 L900 660"];

export function WorldMapSection() {
  const t = useT();
  const { lang } = useLanguage();
  const canvasRef = React.useRef<HTMLDivElement>(null);
  // Random building/street geometry is generated client-side only to avoid SSR hydration drift.
  const [geo, setGeo] = React.useState<{ streets: string[]; buildings: { x: number; y: number; w: number; h: number; r: number }[] }>({
    streets: [],
    buildings: [],
  });

  React.useEffect(() => {
    const streets: string[] = [...BLVDS.map((p) => `blvd:${p}`)];
    for (let i = 0; i < 15; i++) {
      const y = 60 + i * 40;
      streets.push(`M0 ${y} L1200 ${y - 14}`);
    }
    for (let i = 0; i < 20; i++) {
      const x = 40 + i * 62;
      streets.push(`M${x} 0 L${x + 18} 640`);
    }
    const inPark = (x: number, y: number) => x < 340 && y < 280;
    const buildings: { x: number; y: number; w: number; h: number; r: number }[] = [];
    for (let gx = 352; gx < 1170; gx += 60) {
      for (let gy = 60; gy < 440; gy += 50) {
        if (Math.random() < 0.2) continue;
        if (gy > 380 && gx < 700) continue;
        if (inPark(gx, gy)) continue;
        buildings.push({
          x: Math.round(gx + Math.random() * 8),
          y: Math.round(gy + Math.random() * 6),
          w: Math.round(22 + Math.random() * 30),
          h: Math.round(16 + Math.random() * 24),
          r: 1.5,
        });
      }
    }
    for (let gx = 430; gx < 840; gx += 28) {
      for (let gy = 300; gy < 420; gy += 24) {
        if (Math.random() < 0.32) continue;
        buildings.push({ x: gx, y: gy, w: Math.round(14 + Math.random() * 12), h: Math.round(11 + Math.random() * 9), r: 1 });
      }
    }
    setGeo({ streets, buildings });
  }, []);

  React.useEffect(() => {
    const el = canvasRef.current;
    if (!el || !("IntersectionObserver" in window)) {
      el?.querySelectorAll(".pin").forEach((p) => p.classList.add("in"));
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          const pins = el.querySelectorAll<HTMLElement>(".pin");
          pins.forEach((p, i) => setTimeout(() => p.classList.add("in"), i * 90));
          io.disconnect();
        }
      },
      { threshold: 0.25 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <section className="sec" id="world">
      <div className="wrap">
        <div className="sec-head reveal">
          <p className="eyebrow">{t({ en: "The world", ro: "Lumea" })}</p>
          <h2>
            {t({ en: "Real places. Real history.", ro: "Locuri reale. Istorie reală." })}
            <br />
            {t({ en: "One veil away.", ro: "La un văl distanță." })}
          </h2>
          <p>
            {t({
              en: "Every game is anchored to streets you can walk tonight. Tap a pin to see what's hidden there.",
              ro: "Fiecare joc e ancorat în străzi pe care le poți parcurge diseară. Atinge un ac ca să vezi ce e ascuns acolo.",
            })}
          </p>
        </div>
        <div className="map-shell reveal">
          <div className="map-canvas" ref={canvasRef}>
            <svg className="map-svg" viewBox="0 0 1200 640" preserveAspectRatio="xMidYMid slice" aria-hidden>
              <defs>
                <linearGradient id="riv" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor="#1b3a5c" />
                  <stop offset="1" stopColor="#11243a" />
                </linearGradient>
              </defs>
              <polygon id="park" points="120,118 296,98 332,228 178,272 86,206" />
              <path
                d="M-20 470 C 200 430, 360 520, 560 470 C 760 420, 940 500, 1220 450 L 1220 700 L -20 700 Z"
                fill="url(#riv)"
                opacity=".5"
              />
              <g className="map-buildings">
                {geo.buildings.map((b, i) => (
                  <rect key={i} x={b.x} y={b.y} width={b.w} height={b.h} rx={b.r} />
                ))}
              </g>
              <g className="map-streets" fill="none">
                {geo.streets.map((s, i) =>
                  s.startsWith("blvd:") ? (
                    <path key={i} className="blvd" d={s.slice(5)} />
                  ) : (
                    <path key={i} d={s} />
                  ),
                )}
              </g>
              <path d="M-20 470 C 200 430, 360 520, 560 470 C 760 420, 940 500, 1220 450" stroke="#2a5d8a" strokeWidth="3" fill="none" opacity=".6" />
              <g className="map-labels">
                <text x="120" y="196">
                  Parcul Cișmigiu
                </text>
                <text className="water" x="250" y="528" transform="rotate(-7 250 528)">
                  Dâmbovița
                </text>
                <text className="obj" x="452" y="296">
                  Centrul Vechi
                </text>
                <text className="obj" x="916" y="244">
                  Calea Victoriei
                </text>
                <text className="obj" x="700" y="150">
                  Bd. Magheru
                </text>
              </g>
            </svg>

            {PINS.map((p, i) => {
              const [title, meta] = lang === "ro" ? p.ro : p.en;
              return (
                <div className="pin" key={i} style={{ left: `${p.x}%`, top: `${p.y}%` }} tabIndex={0} role="button" aria-label={title}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- decorative inline marker, sized via CSS */}
                  <img src="/brand/veil-marker.svg" alt="" aria-hidden draggable={false} />
                  <div className="pop">
                    <b>{title}</b>
                    <span className="meta">{meta}</span>
                  </div>
                </div>
              );
            })}

            <div className="map-legend">
              <span className="chip">{t({ en: "14 live games", ro: "14 jocuri live" })}</span>
              <span className="chip">București</span>
              <span className="chip">{t({ en: "Tonight", ro: "Diseară" })}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
