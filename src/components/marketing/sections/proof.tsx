"use client";

import { useT } from "@/components/language-provider";
import { CountUp } from "@/components/marketing/effects";

const STATS = [
  { end: 14, suffix: "", label: { en: "Live games in București", ro: "Jocuri live în București" } },
  { end: 38000, suffix: "+", label: { en: "Steps solved on the street", ro: "Pași rezolvați în stradă" } },
  { end: 120, suffix: "+", label: { en: "Creators earning", ro: "Creatori care câștigă" } },
  { end: 47, suffix: " min", label: { en: "Average playthrough", ro: "Durată medie" } },
];

export function ProofSection() {
  const t = useT();
  return (
    <section className="sec" id="proof" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <div className="sec-head reveal">
          <p className="eyebrow">{t({ en: "The city, so far", ro: "Orașul, până acum" })}</p>
        </div>
        <div className="stats">
          {STATS.map((s, i) => (
            <div className="stat reveal" key={i}>
              <CountUp className="v num" end={s.end} suffix={s.suffix} />
              <div className="l">{t(s.label)}</div>
            </div>
          ))}
        </div>
        <div className="quotes">
          <div className="quote reveal">
            <p>
              {t({
                en: "“We thought we knew Centrul Vechi. We'd walked past the gate a hundred times and never once looked up.”",
                ro: "„Credeam că știm Centrul Vechi. Trecuserăm de poartă de o sută de ori și nu ne uitaserăm niciodată în sus.”",
              })}
            </p>
            <div className="who">
              {t({
                en: "— Ana & Matei · finished “The Lion's Gate” in 39 min",
                ro: "— Ana & Matei · au terminat „Poarta Leului” în 39 min",
              })}
            </div>
          </div>
          <div className="quote reveal">
            <p>
              {t({
                en: "“I wrote a game about my own street. Last month it paid my rent.”",
                ro: "„Am scris un joc despre strada mea. Luna trecută mi-a plătit chiria.”",
              })}
            </p>
            <div className="who">{t({ en: "— Dragoș · creator, 3 published games", ro: "— Dragoș · creator, 3 jocuri publicate" })}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
