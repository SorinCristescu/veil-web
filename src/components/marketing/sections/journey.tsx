"use client";

import * as React from "react";
import { useReducedMotion } from "motion/react";
import { useLanguage, useT } from "@/components/language-provider";
import { JourneyScene } from "@/components/marketing/journey-scene";

const BEAT_NAMES = {
  en: [
    "On the route",
    "At the checkpoint",
    "A merchant interrupts",
    "You solved it",
    "Climbing the board",
  ],
  ro: [
    "Pe traseu",
    "La punctul de control",
    "Un local te întrerupe",
    "Ai rezolvat",
    "Urci în clasament",
  ],
};
const TIMES = ["12:48", "11:21", "11:21", "11:04", "11:02"];

export function JourneySection() {
  const t = useT();
  const { lang } = useLanguage();
  const reduced = useReducedMotion();
  const trackRef = React.useRef<HTMLDivElement>(null);
  // Continuous scroll progress (0→1) for the 3D scene; kept in a ref so the
  // per-frame camera updates never trigger React re-renders.
  const progressRef = React.useRef(0);
  const [beat, setBeat] = React.useState(0);

  React.useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const rect = track.getBoundingClientRect();
      const total = rect.height - window.innerHeight;
      const progress =
        total > 0 ? Math.min(1, Math.max(0, -rect.top / total)) : 0;
      progressRef.current = progress;
      setBeat(Math.min(4, Math.floor(progress * 5)));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const on = (n: number) => (beat === n ? "screen on" : "screen");

  return (
    <section className="journey" id="journey" aria-label="One playthrough">
      <div className="journey-track" ref={trackRef}>
        <div className="journey-stage">
          <div className="journey-bg" aria-hidden />
          {!reduced && <JourneyScene progressRef={progressRef} />}
          <div className="journey-grade" aria-hidden />

          <div className="journey-head reveal">
            <p className="eyebrow">
              {t({ en: "One playthrough · live", ro: "Un joc · live" })}
            </p>
            <h2>{BEAT_NAMES[lang][beat]}</h2>
          </div>

          <div className="hud" aria-hidden>
            <div className="hud-screen">
              <div className="hud-island" />
              <div className="hud-status">
                <span className="hud-step">STEP {beat + 1} / 5</span>
                <span className={beat === 2 ? "hud-timer paused" : "hud-timer"}>
                  {TIMES[beat]}
                </span>
              </div>

              <div className={beat === 2 ? "push on" : "push"}>
                <div className="push-ic">☕</div>
                <div>
                  <b>Cărturești Carusel</b>
                  <span>
                    {t({
                      en: "Buy a coffee — unlock a bonus hint. Timer paused.",
                      ro: "Ia o cafea — deblochezi un indiciu. Timer pe pauză.",
                    })}
                  </span>
                </div>
              </div>

              {/* SCREEN 0 — map with the route drawing in */}
              <div className={`${on(0)} lb-screen`} style={{ padding: 0 }}>
                <svg
                  className="mini-map"
                  viewBox="0 0 220 380"
                  preserveAspectRatio="xMidYMid slice"
                >
                  <rect width="220" height="380" fill="#0a0c16" />
                  <g
                    stroke="#1c2038"
                    strokeWidth="6"
                    fill="none"
                    strokeLinecap="round"
                  >
                    <path d="M-10 90 L230 72" />
                    <path d="M-10 168 L230 150" />
                    <path d="M-10 250 L230 236" />
                    <path d="M44 -10 L70 390" />
                    <path d="M118 -10 L138 390" />
                    <path d="M188 -10 L204 390" />
                  </g>
                  <path
                    d="M-10 305 Q 70 285 120 305 T 230 296"
                    stroke="#15324d"
                    strokeWidth="13"
                    fill="none"
                    opacity=".85"
                  />
                  <g className="vmark" transform="translate(60,300)">
                    <circle r="5" fill="#D9AC55" />
                  </g>
                  <g className="vmark" transform="translate(120,200)">
                    <circle r="5" fill="#D9AC55" />
                  </g>
                  <g className="vmark" transform="translate(165,95)">
                    <circle r="5" fill="#D9AC55" />
                  </g>
                  <path
                    className="route"
                    d="M60 300 Q 85 250 120 200 Q 150 150 165 95"
                  />
                </svg>
                <div className="screen-cap">
                  <b>{t({ en: "On the route", ro: "Pe traseu" })}</b>
                  <span>
                    {t({
                      en: "Curtea Veche · 1459 · 240 m to step 1",
                      ro: "Curtea Veche · 1459 · 240 m până la pasul 1",
                    })}
                  </span>
                </div>
              </div>

              {/* SCREEN 1 — AR experience */}
              <div className={`${on(1)} ar-screen`}>
                <div className="ar-view">
                  <div className="ar-grid" />
                  <div className="ar-ghost" />
                  <div className="ar-ret" />
                </div>
                <div className="screen-cap">
                  <b>
                    {t({
                      en: "The voievod steps out of the stone.",
                      ro: "Voievodul iese din statuie.",
                    })}
                  </b>
                  <span>
                    {t({
                      en: "AR · point the camera at the gate",
                      ro: "AR · îndreaptă camera spre poartă",
                    })}
                  </span>
                </div>
              </div>

              {/* SCREEN 2 — between steps, merchant pause */}
              <div className={`${on(2)} lb-screen`} style={{ padding: 0 }}>
                <svg
                  className="mini-map"
                  viewBox="0 0 220 380"
                  preserveAspectRatio="xMidYMid slice"
                >
                  <rect width="220" height="380" fill="#0a0c16" />
                  <g
                    stroke="#1c2038"
                    strokeWidth="6"
                    fill="none"
                    strokeLinecap="round"
                  >
                    <path d="M-10 90 L230 72" />
                    <path d="M-10 168 L230 150" />
                    <path d="M-10 250 L230 236" />
                    <path d="M44 -10 L70 390" />
                    <path d="M118 -10 L138 390" />
                    <path d="M188 -10 L204 390" />
                  </g>
                  <path
                    d="M60 300 Q 85 250 120 200 Q 150 150 165 95"
                    stroke="#D9AC55"
                    strokeWidth="2.6"
                    fill="none"
                    strokeLinecap="round"
                    opacity=".5"
                  />
                  <g className="vmark" transform="translate(60,300)">
                    <circle r="5" fill="#5a4a2a" />
                  </g>
                  <g className="vmark" transform="translate(120,200)">
                    <circle r="6" fill="#F3D9DA" />
                  </g>
                  <g className="vmark" transform="translate(165,95)">
                    <circle r="5" fill="#D9AC55" />
                  </g>
                </svg>
                <div className="screen-cap">
                  <b>
                    {t({
                      en: "Between steps — take a pause",
                      ro: "Între pași — ia o pauză",
                    })}
                  </b>
                  <span>
                    {t({
                      en: "Timer paused · a merchant is nearby",
                      ro: "Timer pe pauză · o cafenea este aproape",
                    })}
                  </span>
                </div>
              </div>

              {/* SCREEN 3 — congratulations */}
              <div className={`${on(3)} win-screen`}>
                <div className="win-burst">
                  <span className="win-ring" />
                  <span
                    className="win-ring"
                    style={{ animationDelay: ".22s" }}
                  />
                  <span className="win-check">✓</span>
                </div>
                <h4>
                  {t({
                    en: "The veil lifts. You solved it.",
                    ro: "Vălul se ridică. Ai rezolvat.",
                  })}
                </h4>
                <p className="win-sub">
                  {t({
                    en: "5 steps · 11:02 on the clock",
                    ro: "5 pași · 11:02 pe ceas",
                  })}
                </p>
                <div className="confetti">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <i key={i} />
                  ))}
                </div>
              </div>

              {/* SCREEN 4 — leaderboard climb */}
              <div className={`${on(4)} lb-screen`}>
                <div className="lb-head">
                  {t({ en: "București · tonight", ro: "București · diseară" })}
                </div>
                <div className="lb-list">
                  <div
                    className="lb-row"
                    style={{ transform: "translateY(0)" }}
                  >
                    <span className="rk">1</span>
                    <span className="nm">@andra.r</span>
                    <span className="tm">10:41</span>
                  </div>
                  <div
                    className="lb-row you"
                    style={{ transform: "translateY(92px)" }}
                  >
                    <span className="rk">2</span>
                    <span className="nm">{t({ en: "@you", ro: "@tu" })}</span>
                    <span className="tm">11:02</span>
                    <span className="climb">▲2</span>
                  </div>
                  <div
                    className="lb-row"
                    style={{ transform: "translateY(-46px)" }}
                  >
                    <span className="rk">3</span>
                    <span className="nm">@vladp</span>
                    <span className="tm">11:20</span>
                  </div>
                  <div
                    className="lb-row"
                    style={{ transform: "translateY(-46px)" }}
                  >
                    <span className="rk">4</span>
                    <span className="nm">@maria_b</span>
                    <span className="tm">11:48</span>
                  </div>
                </div>
                <div className="screen-cap" style={{ background: "none" }}>
                  <b>
                    {t({
                      en: "You climbed to #2 in București.",
                      ro: "Ai urcat pe locul 2 în București.",
                    })}
                  </b>
                  <span>
                    {t({
                      en: "+2 positions tonight",
                      ro: "+2 poziții diseară",
                    })}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="journey-progress">
            {Array.from({ length: 5 }).map((_, i) => (
              <i key={i} className={i <= beat ? "on" : undefined} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
