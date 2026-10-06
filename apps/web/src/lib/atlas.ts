import { atlasFlights, atlasRegions, atlasVisits, type AtlasRegion, type AtlasVisit } from "@/lib/data";

export const atlasYears = ["2024", "2025", "2026", "All time"] as const;
export type AtlasYear = (typeof atlasYears)[number];

export function visitsFor(year: AtlasYear): AtlasVisit[] {
  return year === "All time" ? atlasVisits : atlasVisits.filter((v) => v.year === Number(year));
}

export function flightsFor(year: AtlasYear): number {
  return year === "All time" ? Object.values(atlasFlights).reduce((a, b) => a + b, 0) : atlasFlights[Number(year)] ?? 0;
}

// Days spent per country (by ISO numeric code), plus its name.
export function daysByCountry(visits: AtlasVisit[]): Map<string, { name: string; days: number }> {
  const out = new Map<string, { name: string; days: number }>();
  for (const v of visits) out.set(v.iso, { name: v.name, days: (out.get(v.iso)?.days ?? 0) + v.days });
  return out;
}

export interface RegionStats extends AtlasRegion {
  visited: number;
  daysByMonth: number[];
}

// Per region: distinct countries visited and days by calendar month (summed across years for "All time").
export function regionStats(visits: AtlasVisit[]): RegionStats[] {
  return atlasRegions.map((r) => {
    const mine = visits.filter((v) => v.region === r.id);
    const daysByMonth = Array<number>(12).fill(0);
    for (const v of mine) daysByMonth[v.month] += v.days;
    return { ...r, visited: new Set(mine.map((v) => v.iso)).size, daysByMonth };
  });
}
