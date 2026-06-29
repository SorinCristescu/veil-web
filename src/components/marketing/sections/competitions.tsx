"use client";

import { useT } from "@/components/language-provider";
import { CountUp } from "@/components/marketing/effects";

const TIERS = [
  {
    pl: { en: "1st place", ro: "Locul 1" },
    amt: "1500 ron",
    small: { en: "+ permanent city crown", ro: "+ coroana orașului" },
  },
  {
    pl: { en: "2nd place", ro: "Locul 2" },
    amt: "1000 ron",
    small: { en: "+ next season seeded", ro: "+ calificare sezonul viitor" },
  },
  {
    pl: { en: "3rd place", ro: "Locul 3" },
    amt: "500 ron",
    small: { en: "+ founder badge", ro: "+ insignă fondator" },
  },
];

export function CompetitionsSection() {
  const t = useT();
  return (
    <section className="sec" id="competitions">
      <div className="wrap">
        <div className="comp reveal">
          <div className="wrap2">
            <p className="eyebrow">
              {t({
                en: "This weekend · București",
                ro: "Weekendul acesta · București",
              })}
            </p>
            <h2>
              <span style={{ display: "block" }}>
                {t({ en: "The Night Race.", ro: "Cursa Nopții." })}
              </span>
              <span style={{ display: "block" }}>
                {t({
                  en: "One city, one prize pool.",
                  ro: "Un oraș, un fond de premii.",
                })}
              </span>
            </h2>
            <CountUp
              className="pool num"
              style={{ marginTop: "32px", marginBottom: "32px" }}
              end={3000}
              suffix=" ron"
            />
            <p className="muted" style={{ color: "#8C8CA1", maxWidth: "46ch" }}>
              {t({
                en: "Buy in for 50 ron, run the old-city route against the clock, and split the pool with the fastest crews of the night.",
                ro: "Intri cu 50 ron, parcurgi traseul orașului vechi contra cronometru și împarți fondul cu cele mai rapide echipe ale nopții.",
              })}
            </p>
            <div className="tiers">
              {TIERS.map((tier, i) => (
                <div className="tier" key={i}>
                  <div className="pl">{t(tier.pl)}</div>
                  <div className="amt num">{tier.amt}</div>
                  <small>{t(tier.small)}</small>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
