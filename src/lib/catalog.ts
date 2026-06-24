// Server-safe shared types for the public games catalog. No server imports here,
// so both server reads and client components can use it (types are erased; the
// formatter is pure).

export interface GamePrice {
  cents: number;
  currency: string;
}

export interface GameCard {
  id: string;
  title: string;
  synopsis: string | null;
  cityId: string;
  cityName: string | null;
  difficulty: string | null;
  durationMinutes: number | null;
  usesAr: boolean;
  price: GamePrice | null;
  stepCount: number;
  coverImageUrl: string | null;
  coverAlt: string | null;
}

export interface PublicGameDetail extends GameCard {
  theme: string | null;
  safetyNotes: string | null;
  accessibilityNotes: string | null;
  languageTags: string[];
}

/** Format a price as a localized currency string, e.g. "€12.00". */
export function formatPrice(price: GamePrice): string {
  return new Intl.NumberFormat(undefined, { style: "currency", currency: price.currency }).format(
    price.cents / 100,
  );
}
