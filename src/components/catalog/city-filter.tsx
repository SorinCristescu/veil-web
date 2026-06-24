"use client";

import Link from "next/link";
import { useT } from "@/components/language-provider";

type City = { id: string; name: string };

export function CityFilter({ cities, activeCityId }: { cities: City[]; activeCityId: string | null }) {
  const t = useT();
  if (cities.length === 0) return null;
  return (
    <div className="cat-filter">
      <Link href="/games" className={`cat-chip${activeCityId ? "" : " on"}`}>
        {t({ en: "All cities", ro: "Toate orașele" })}
      </Link>
      {cities.map((c) => (
        <Link
          key={c.id}
          href={`/games?city=${c.id}`}
          className={`cat-chip${activeCityId === c.id ? " on" : ""}`}
        >
          {c.name}
        </Link>
      ))}
    </div>
  );
}
