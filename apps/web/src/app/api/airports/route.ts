import { airport, searchAirports } from "@/lib/airports";

// Airport picker for Explore: GET /api/airports?q=milan → up to 8 matches; ?code=MXP → that airport or 404.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const code = params.get("code");
  if (code) {
    const a = airport(code);
    return a ? Response.json(a) : Response.json({ error: "Unknown airport" }, { status: 404 });
  }
  return Response.json(searchAirports(params.get("q") ?? ""), { headers: { "cache-control": "public, max-age=86400" } });
}
