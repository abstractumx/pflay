import { airport } from "@/lib/airports";
import { routeGlobe } from "@/lib/routeglobe";

// Globe geometry for Explore's flight preview: GET /api/globe?route=MXP,FRA,JFK.
// Projected on the server so the browser never loads the TopoJSON (same reasoning as the Atlas).
// An unknown stop is skipped rather than failing the whole map; only a route without two known ends is a 404.
export async function GET(request: Request) {
  const codes = (new URL(request.url).searchParams.get("route") ?? "").split(",").map((c) => c.trim().toUpperCase()).filter(Boolean);
  const known = codes.filter((c) => airport(c));
  if (known.length < 2) return Response.json({ error: "Unknown airports", missing: codes.filter((c) => !airport(c)) }, { status: 404 });
  return Response.json(routeGlobe([{ id: "route", route: known }]), { headers: { "cache-control": "public, max-age=86400" } });
}
