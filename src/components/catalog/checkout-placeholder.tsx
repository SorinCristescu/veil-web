"use client";

import Link from "next/link";
import { useT } from "@/components/language-provider";
import { formatPrice, type GamePrice } from "@/lib/catalog";

export function CheckoutPlaceholder({
  gameId,
  title,
  price,
}: {
  gameId: string;
  title: string;
  price: GamePrice | null;
}) {
  const t = useT();
  return (
    <section className="wrap cat-checkout">
      <div className="cat-panel">
        <h1>
          {price
            ? t({ en: "Payment coming soon", ro: "Plata vine în curând" })
            : t({ en: "Get the app to start playing", ro: "Descarcă aplicația ca să începi" })}
        </h1>
        <p>
          {price
            ? t({
                en: "Checkout isn't live yet. We saved your spot — you'll be able to pay here shortly.",
                ro: "Plata nu este încă activă. Ți-am reținut locul — vei putea plăti aici în curând.",
              })
            : t({
                en: "This game is free. The mobile app is where the adventure begins.",
                ro: "Acest joc este gratuit. Aventura începe în aplicația mobilă.",
              })}
        </p>
        <div className="cat-summary">
          <span>{title}</span>
          <span className="v">
            {price ? formatPrice(price) : t({ en: "Free", ro: "Gratuit" })}
          </span>
        </div>
        <Link href={`/games/${gameId}`} className="cat-back">
          {t({ en: "← Back to game", ro: "← Înapoi la joc" })}
        </Link>
      </div>
    </section>
  );
}
