import { geoEqualEarth, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/countries-110m.json";

export interface CountryPath {
  id: string;
  name: string;
  d: string;
}

export const MAP_W = 960;
export const MAP_H = 470;

// World outlines for the Travel Atlas, projected once on the server. Paths are rounded to 1 decimal so the
// markup is identical everywhere (no hydration mismatch) and the client never loads the TopoJSON.
function projected() {
  const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  const countries = feature(topo, topo.objects.countries).features.filter((c) => c.id !== "010"); // no Antarctica
  const projection = geoEqualEarth().fitSize([MAP_W, MAP_H], { type: "FeatureCollection", features: countries });
  return { countries, projection };
}

export function worldPaths(): CountryPath[] {
  const { countries, projection } = projected();
  const path = geoPath(projection).digits(1);
  return countries.map((c) => ({ id: c.id === undefined ? `x-${c.properties.name}` : String(c.id), name: c.properties.name, d: path(c) ?? "" })).filter((c) => c.d);
}

// Points (e.g. company branches) on the same projection as worldPaths(), rounded to 1 decimal.
export interface MapPoint { id: string; x: number; y: number }
export function projectPoints(points: { id: string; lonLat: [number, number] }[]): MapPoint[] {
  const { projection } = projected();
  const r = (v: number) => Math.round(v * 10) / 10;
  return points.map((p) => { const [x, y] = projection(p.lonLat) ?? [0, 0]; return { id: p.id, x: r(x), y: r(y) }; });
}
