"use client";

import { useT } from "@/components/language-provider";

type Localized = { en: string; ro: string };
type QA = { q: Localized; a: Localized };

const FAQS: QA[] = [
  {
    q: { en: "What is Veil?", ro: "Ce este Veil?" },
    a: {
      en: "Veil turns the city around you into a playable mystery. Follow clues on foot, unlock real places, and reveal stories hidden in the streets you walk every day.",
      ro: "Veil transformă orașul din jurul tău într-un mister jucabil. Urmărești indicii pe jos, deblochezi locuri reale și dezvălui povești ascunse pe străzile pe care le parcurgi zilnic.",
    },
  },
  {
    q: { en: "What do I need to play?", ro: "De ce am nevoie ca să joc?" },
    a: {
      en: "Just your phone and a pair of comfortable shoes. Download the app, pick a game near you, and start walking — no extra equipment required.",
      ro: "Doar telefonul și o pereche de pantofi comozi. Descarci aplicația, alegi un joc din apropiere și pornești la pas — fără echipament suplimentar.",
    },
  },
  {
    q: { en: "Where can I play?", ro: "Unde pot să joc?" },
    a: {
      en: "Veil is live across București today, with new neighbourhoods and cities being added by creators all the time. Open the map to see what's playable near you.",
      ro: "Veil este disponibil în București acum, iar creatorii adaugă constant cartiere și orașe noi. Deschide harta ca să vezi ce poți juca în apropiere.",
    },
  },
  {
    q: { en: "How much does it cost?", ro: "Cât costă?" },
    a: {
      en: "Many games are free to start. Premium games and competitions have a small entry price set by their creator, shown clearly before you begin.",
      ro: "Multe jocuri pot fi începute gratuit. Jocurile premium și competițiile au un preț mic de acces stabilit de creator, afișat clar înainte să începi.",
    },
  },
  {
    q: { en: "How do creators earn money?", ro: "Cum câștigă bani creatorii?" },
    a: {
      en: "Creators build games about the places they know and earn a share of every play. Publish a game, grow your audience, and get paid as people explore your story.",
      ro: "Creatorii construiesc jocuri despre locurile pe care le cunosc și câștigă o parte din fiecare joc. Publici un joc, îți crești audiența și ești plătit pe măsură ce oamenii îți explorează povestea.",
    },
  },
  {
    q: { en: "Is it safe to play?", ro: "Este sigur să joc?" },
    a: {
      en: "Games keep you on public streets and well-trodden paths, and you can play solo or with friends at your own pace. Always stay aware of your surroundings and traffic.",
      ro: "Jocurile te mențin pe străzi publice și pe trasee umblate, iar poți juca singur sau cu prietenii, în ritmul tău. Fii mereu atent la împrejurimi și la trafic.",
    },
  },
];

export function FaqSection() {
  const t = useT();
  return (
    <section className="sec faq" id="faq" style={{ paddingTop: 0 }}>
      <div className="wrap">
        <div className="sec-head center reveal">
          <p className="eyebrow">{t({ en: "Questions", ro: "Întrebări" })}</p>
          <h2>{t({ en: "Things players ask", ro: "Ce întreabă jucătorii" })}</h2>
        </div>
        <div className="faq-list">
          {FAQS.map((item, i) => (
            <details className="faq-item reveal" key={i}>
              <summary>
                <span className="faq-q">{t(item.q)}</span>
                <span className="faq-mark" aria-hidden="true" />
              </summary>
              <p className="faq-a">{t(item.a)}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
