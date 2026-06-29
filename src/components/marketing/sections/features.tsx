"use client";

import type { ReactNode } from "react";
import { useT } from "@/components/language-provider";

type Feature = { icon: ReactNode; title: { en: string; ro: string }; body: { en: string; ro: string } };

const FEATURES: Feature[] = [
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="6" y="2" width="12" height="20" rx="2" />
        <path d="M9 18h6" />
      </svg>
    ),
    title: { en: "AR characters", ro: "Personaje AR" },
    body: {
      en: "Raise the phone and the hidden steps out of the stone — anchored to the exact spot.",
      ro: "Ridică telefonul și ascunsul iese din piatră — fixat în locul exact.",
    },
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    ),
    title: { en: "Timed leaderboards", ro: "Clasamente cronometrate" },
    body: {
      en: "Solve faster, climb higher. City and global boards reset weekly.",
      ro: "Rezolvi mai repede, urci mai sus. Clasamentele de oraș și globale se resetează săptămânal.",
    },
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <circle cx="9" cy="8" r="3" />
        <circle cx="17" cy="9" r="2.4" />
        <path d="M3 20c0-3 2.7-5 6-5s6 2 6 5M15.5 20c0-2 1-3.6 3-4" />
      </svg>
    ),
    title: { en: "Team play", ro: "Joc în echipă" },
    body: {
      en: "Split the riddles, share the map, finish as a crew — up to five phones on one story.",
      ro: "Împărțiți ghicitorile, partajați harta, terminați ca echipă. Până la cinci telefoane pe o poveste.",
    },
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M6 4h12v4a6 6 0 0 1-12 0z" />
        <path d="M9 14v3h6v-3M8 20h8" />
      </svg>
    ),
    title: { en: "Paid competitions", ro: "Competiții cu premii" },
    body: {
      en: "Buy in, race the clock, split a real prize pool — settled fairly, paid out fast.",
      ro: "Plătești intrarea, lupți cu ceasul, împarți un fond de premii real. Soluționat corect, plătit rapid.",
    },
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M4 6l16-2v14L4 20z" />
        <path d="M9 5v14M15 4v14" />
      </svg>
    ),
    title: { en: "City-guide mode", ro: "Mod ghid de oraș" },
    body: {
      en: "No timer, no race — just the stories, walked at the pace of a curious local.",
      ro: "Fără cronometru, fără cursă — doar poveștile. Aceleași trasee, în ritmul unui localnic curios.",
    },
  },
  {
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M12 21s-7-4.6-7-10a7 7 0 0 1 14 0c0 5.4-7 10-7 10z" />
        <circle cx="12" cy="11" r="2.4" />
      </svg>
    ),
    title: { en: "Stand in the right spot", ro: "Stai în loc" },
    body: {
      en: "Steps unlock by geofence. You don't guess the answer; you walk to it.",
      ro: "Pașii se deblochează prin geofence — 20–30 m pentru eroarea GPS. Nu ghicești răspunsul; mergi spre el.",
    },
  },
];

export function FeaturesSection() {
  const t = useT();
  return (
    <section className="sec" id="features" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <div className="sec-head reveal">
          <p className="eyebrow">{t({ en: "How it plays", ro: "Cum se joacă" })}</p>
          <h2>{t({ en: "A game built from the street up.", ro: "Un joc construit din stradă în sus." })}</h2>
        </div>
        <div className="feat-grid">
          {FEATURES.map((f, i) => (
            <div className="feat reveal" key={i}>
              <div className="ic">{f.icon}</div>
              <h3>{t(f.title)}</h3>
              <p>{t(f.body)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
