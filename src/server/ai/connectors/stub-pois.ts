import type { RawPoi } from "./overpass";

/**
 * Offline fallback: a small set of REAL Bucharest landmarks (accurate coords) so
 * the Location Scout works without live Overpass/Wikidata access. These are real
 * places — grounding is preserved; only the live retrieval is stubbed. The
 * Chronicler (later phase) fetches cited facts; here we just need real anchors.
 */
export const BUCHAREST_STUB_POIS: RawPoi[] = [
  { name: "Stavropoleos Monastery", lat: 44.4318, lng: 26.0976, category: "church" },
  { name: "CEC Palace", lat: 44.4319, lng: 26.0966, category: "historic_building" },
  { name: "Caru' cu Bere", lat: 44.4314, lng: 26.0975, category: "historic_restaurant" },
  { name: "Curtea Veche (Old Princely Court)", lat: 44.4308, lng: 26.1019, category: "ruins" },
  { name: "National Bank of Romania", lat: 44.4325, lng: 26.0972, category: "historic_building" },
  { name: "Cărturești Carusel", lat: 44.4319, lng: 26.1019, category: "landmark" },
  { name: "Pasajul Macca-Vilacrosse", lat: 44.4329, lng: 26.0975, category: "arcade" },
  { name: "Hanul lui Manuc", lat: 44.4297, lng: 26.1025, category: "historic_inn" },
  { name: "Biserica Sfântul Anton", lat: 44.4307, lng: 26.1021, category: "church" },
  { name: "University Square", lat: 44.4357, lng: 26.1009, category: "square" },
  { name: "Romanian Athenaeum", lat: 44.4413, lng: 26.0972, category: "concert_hall" },
  { name: "Cişmigiu Gardens", lat: 44.4366, lng: 26.0894, category: "park" },
];
