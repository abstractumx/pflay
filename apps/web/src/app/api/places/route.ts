import { searchPlaces } from "@/lib/places";

// City or area picker for hotel search: GET /api/places?q=brera → up to 8 places with coordinates.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
  return Response.json(searchPlaces(q), { headers: { "cache-control": "public, max-age=86400" } });
}
