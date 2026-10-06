import "server-only";
import rows from "./places.json";

// Cities over 15,000 people and named areas inside cities (GeoNames, CC BY 4.0; ~34,000;
// regenerate with `npm run data:places`). Server-only: the browser reaches it through /api/places.

export interface Place {
  name: string;
  city: string | null; // the city an area belongs to ("Brera" → "Milan"); null for a city
  country: string; // ISO 3166-1 alpha-2
  at: [number, number]; // [lon, lat]
  label: string; // "Brera, Milan" / "Milan"
}

type Row = [string, string, number, number, 0 | 1, number, string, string];
const table = rows as Row[];

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const index = table.map((r) => ({ row: r, name: fold(r[0]), alts: r[7] ? fold(r[7]).split(",") : [] }));

const toPlace = (r: Row): Place => {
  const city = r[4] && r[6] ? r[6] : null;
  return { name: r[0], city, country: r[1], at: [r[3], r[2]], label: city ? `${r[0]}, ${city}` : r[0] };
};

// Name prefix first, then a word of the name, then alternate names ("Milano", "München"); bigger places first
// (rows are sorted by population). "brera milan" also works: the extra words must match the area's city.
export function searchPlaces(query: string, limit = 8): Place[] {
  const [head, ...rest] = fold(query.trim()).split(/[\s,]+/).filter(Boolean);
  if (!head) return [];
  const q = [head, ...rest].join(" ");
  const score = (e: (typeof index)[number]) => {
    if (e.name === q) return 0;
    if (e.name.startsWith(q) || e.alts.includes(q)) return 1; // "roma" → Rome
    if (e.name.split(/[\s-]+/).some((w) => w.startsWith(q))) return 2;
    if (e.alts.some((a) => a.startsWith(q))) return 3;
    if (rest.length && e.row[4] && e.name.startsWith(head) && fold(e.row[6]).startsWith(rest.join(" "))) return 1;
    return -1;
  };
  const hits: { e: (typeof index)[number]; s: number }[] = [];
  for (const e of index) {
    const s = score(e);
    if (s >= 0) hits.push({ e, s });
  }
  return hits.sort((a, b) => a.s - b.s).slice(0, limit).map((h) => toPlace(h.e.row));
}
