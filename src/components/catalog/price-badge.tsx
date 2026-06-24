"use client";

import { useT } from "@/components/language-provider";
import { formatPrice, type GamePrice } from "@/lib/catalog";

export function PriceBadge({ price }: { price: GamePrice | null }) {
  const t = useT();
  return <span className="cat-price">{price ? formatPrice(price) : t({ en: "Free", ro: "Gratuit" })}</span>;
}
