import "server-only";
import rows from "./airports.json";

// Every open airport with an IATA code (OurAirports, ~9,000; regenerate with `npm run data:airports`).
// Server-only: the JSON is ~700 KB, so the browser reaches it through /api/airports and /api/globe.

export interface Airport {
  code: string;
  name: string;
  city: string;
  country: string; // ISO 3166-1 alpha-2
  at: [number, number]; // [lon, lat]
}

type Row = [string, string, string, string, number, number, number, string];
const table = rows as Row[];

const toAirport = (r: Row): Airport => ({ code: r[0], name: r[1], city: r[2], country: r[3], at: [r[4], r[5]] });
const byCode = new Map(table.map((r) => [r[0], r]));

export function airport(code: string): Airport | undefined {
  const r = byCode.get(code.trim().toUpperCase());
  return r && toAirport(r);
}

// Accent- and case-insensitive: "zurich" finds "Zürich".
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const index = table.map((r) => ({ row: r, city: fold(r[2]), name: fold(r[1]), keywords: fold(r[7]) }));

// Picker search: exact code, then code prefix or metro code, city, name, aliases; airports with scheduled service first.
export function searchAirports(query: string, limit = 8): Airport[] {
  const q = fold(query.trim());
  if (!q) return [];
  const words = (s: string) => s.split(/[\s,()/-]+/);
  const score = (e: (typeof index)[number]) => {
    const code = e.row[0].toLowerCase();
    if (code === q) return 0;
    if (q.length <= 3 && code.startsWith(q)) return 1;
    if (e.keywords && words(e.keywords).includes(q)) return 1; // metro codes: MIL, NYC, LON, PAR, TYO
    if (e.city.startsWith(q)) return 2;
    if (words(e.name).some((w) => w.startsWith(q)) || words(e.city).some((w) => w.startsWith(q))) return 3;
    if (e.keywords && words(e.keywords).some((w) => w.startsWith(q))) return 4;
    if (e.name.includes(q) || e.city.includes(q)) return 5;
    return -1;
  };
  return index
    .map((e) => ({ e, s: score(e) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => a.s - b.s || a.e.row[6] - b.e.row[6])
    .slice(0, limit)
    .map((x) => toAirport(x.e.row));
}
