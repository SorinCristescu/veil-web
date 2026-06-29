"use client";

import Link from "next/link";
import { useT } from "@/components/language-provider";

const STEPS = [
  {
    n: "01",
    title: { en: "AI-draft the story", ro: "Schițează povestea cu AI" },
    body: {
      en: "Pick a district. Veil proposes a plot tied to its real history — you edit, not start from zero.",
      ro: "Alegi un cartier. Veil propune o intrigă legată de istoria lui reală — tu editezi, nu pornești de la zero.",
    },
  },
  {
    n: "02",
    title: { en: "Build steps on the map", ro: "Construiește pașii pe hartă" },
    body: {
      en: "Drop each step on its spot, set the geofence radius, write the riddle and progressive hints.",
      ro: "Fixezi fiecare pas la locul lui, setezi raza geofence, scrii ghicitoarea și indiciile progresive.",
    },
  },
  {
    n: "03",
    title: {
      en: "Price & submit for review",
      ro: "Stabilește prețul & trimite la verificare",
    },
    body: {
      en: "Set a price, attach merchant offers, send it to review — most clear in 48h.",
      ro: "Stabilești un preț, atașezi oferte de la localuri, îl trimiți în coada Admin. Majoritatea trec verificarea în 48h.",
    },
  },
  {
    n: "04",
    title: { en: "Earn on every run", ro: "Câștigi la fiecare partidă" },
    body: {
      en: "Players buy, play, rate. You keep 70% of every ticket, paid via Stripe Connect.",
      ro: "Jucătorii cumpără, joacă, evaluează. Păstrezi 70% din fiecare bilet, plătit prin Stripe Connect.",
    },
  },
];

export function CreatorSection() {
  const t = useT();
  return (
    <section className="sec" id="creator">
      <div className="wrap">
        <div className="sec-head center reveal">
          <p className="eyebrow">
            {t({ en: "The creator experience", ro: "Experiența creatorului" })}
          </p>
          <h2 style={{ textAlign: "center" }}>
            <span className="creator-q" style={{ display: "block" }}>
              {t({
                en: "Know a street nobody else knows?",
                ro: "Știi o stradă pe care n-o știe nimeni?",
              })}
            </span>
            <span style={{ display: "block", color: "var(--l-primary)" }}>
              {t({ en: "Make it a game.", ro: "Fă din ea un joc." })}
            </span>
          </h2>
          <p>
            {t({
              en: "Veil hands you an AI co-writer that drafts a story grounded in real landmarks, a map where you drop the steps, and a payout when players walk your route.",
              ro: "Veil îți dă un co-scriitor AI care schițează o poveste ancorată în repere reale, o hartă pe care fixezi pașii și o plată când jucătorii îți parcurg traseul.",
            })}
          </p>
        </div>
        <div className="creator">
          <div>
            <div className="creator-steps">
              {STEPS.map((s) => (
                <div className="cstep reveal" key={s.n}>
                  <span className="n">{s.n}</span>
                  <div>
                    <h4>{t(s.title)}</h4>
                    <p>{t(s.body)}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="creator-panel reveal" aria-hidden>
            <div className="cp-bar">
              <span className="cp-dot" />
              <span className="cp-dot" />
              <span className="cp-dot" />
              <span style={{ marginLeft: 8 }}>
                {t({
                  en: "Creator Studio — “The Lion's Gate”",
                  ro: "Creator Studio — „Poarta Leului”",
                })}
              </span>
            </div>
            <div className="cp-body">
              <div className="cp-row">
                <span className="k">
                  {t({ en: "District", ro: "Cartier" })}
                </span>
                <span className="v">Centrul Vechi</span>
              </div>
              <div className="cp-row">
                <span className="k">
                  {t({ en: "Steps placed", ro: "Pași plasați" })}
                </span>
                <span className="v num">5 / 5</span>
              </div>
              <div className="cp-row">
                <span className="k">
                  {t({ en: "Avg. play time", ro: "Durată medie" })}
                </span>
                <span className="v num">42 min</span>
              </div>
              <div className="cp-row">
                <span className="k">
                  {t({ en: "Merchant offers", ro: "Oferte locale" })}
                </span>
                <span className="v num">2</span>
              </div>
              <div className="cp-row">
                <span className="k">
                  {t({ en: "Review status", ro: "Stare verificare" })}
                </span>
                <span className="v" style={{ color: "var(--l-success)" }}>
                  ● {t({ en: "Approved", ro: "Aprobat" })}
                </span>
              </div>
              <div className="cp-earn">
                <span
                  className="muted"
                  style={{ fontFamily: "var(--grotesk)", fontSize: ".8rem" }}
                >
                  {t({
                    en: "Earnings · last 30 days",
                    ro: "Câștiguri · ultimele 30 zile",
                  })}
                </span>
                <span className="big num">4.820 ron</span>
              </div>
            </div>
          </div>
        </div>
        <div
          style={{ textAlign: "center", marginTop: "clamp(72px, 11vh, 140px)" }}
        >
          <Link className="btn btn-primary reveal" href="/studio">
            {t({ en: "Open Creator Studio", ro: "Deschide Creator Studio" })}
          </Link>
        </div>
      </div>
    </section>
  );
}
