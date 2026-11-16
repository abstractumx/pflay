import { connection } from "next/server";
import { devBoard, devBoardEnabled } from "@/lib/dev/view";

// The Development sector's data (SEC-07): GET /api/dev/board → DevBoard (lib/dev/types.ts), rebuilt at most every
// 15 s. Local development tool: 404 in a production build unless PFLAY_DEVBOARD=1 (it reads this checkout and
// ~/.claude). Read only.
export async function GET() {
  // Request time only: the reads below are synchronous, so without this a build could prerender (and bake in) them.
  await connection();
  if (!devBoardEnabled()) {
    return Response.json({ error: "The development board runs under `next dev` only (or set PFLAY_DEVBOARD=1)." }, { status: 404 });
  }
  try {
    return Response.json(await devBoard(), { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}
