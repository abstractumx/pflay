import "server-only";
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import world from "world-atlas/countries-110m.json";
import { airport } from "@/lib/airports";

const GLOBE = 240;

export interface RouteGlobe {
  size: number;
  sphere: string;
  graticule: string;
  land: string;
  routes: { id: string; d: string; km: number; points: { code: string; name: string; x: number; y: number }[] }[];
}

// Minimap globe for Explore's flight preview: an orthographic globe turned to face the routes, with
// each route drawn as a great circle. Projected on the server like the Atlas (rounded, no TopoJSON on the client).
// Every code must be a known airport (callers filter with `airport()`).
export function routeGlobe(routes: { id: string; route: string[] }[]): RouteGlobe {
  const topo = world as unknown as Topology<{ countries: GeometryCollection<{ name: string }> }>;
  const land = feature(topo, topo.objects.countries);
  const at = (code: string) => airport(code)!.at;
  const ends = routes.flatMap((r) => [at(r.route[0]), at(r.route[r.route.length - 1])]);
  const [lon, lat] = geoInterpolate(ends[0], ends[1])(0.5);
  const projection = geoOrthographic().rotate([-lon, -lat]).translate([GLOBE / 2, GLOBE / 2]).scale(GLOBE / 2 - 4).clipAngle(90);
  const path = geoPath(projection).digits(1);
  const round = (n: number) => Math.round(n * 10) / 10;
  return {
    size: GLOBE,
    sphere: path({ type: "Sphere" }) ?? "",
    graticule: path(geoGraticule10()) ?? "",
    land: path(land) ?? "",
    routes: routes.map((r) => {
      const coords = r.route.map(at);
      const km = coords.slice(1).reduce((sum, c, i) => sum + geoDistance(coords[i], c) * 6371, 0);
      return {
        id: r.id,
        d: path({ type: "LineString", coordinates: coords }) ?? "",
        km: Math.round(km),
        points: r.route.map((code) => {
          const [x, y] = projection(at(code)) ?? [0, 0];
          return { code, name: airport(code)!.name, x: round(x), y: round(y) };
        }),
      };
    }),
  };
}
