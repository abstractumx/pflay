"use client";

import { useEffect, useState } from "react";
import { Plane } from "lucide-react";
import { Card } from "@/components/ui";
import { minutes, when, type Offer } from "@/lib/api";
import type { RouteGlobe } from "@/lib/routeglobe";

// Minimap of the picked flight offer: its great-circle route on a globe.
// Geometry comes from /api/globe (projected on the server), cached per route.
const cache = new Map<string, RouteGlobe | null>();

export default function FlightPreview({ offer }: { offer: Offer }) {
  const key = (offer.route ?? []).join(",");
  const [globe, setGlobe] = useState<{ key: string; data: RouteGlobe | null } | null>(null);

  useEffect(() => {
    if (cache.has(key)) {
      const t = setTimeout(() => setGlobe({ key, data: cache.get(key) ?? null }), 0);
      return () => clearTimeout(t);
    }
    let live = true;
    fetch(`/api/globe?route=${encodeURIComponent(key)}`)
      .then((r) => (r.ok ? (r.json() as Promise<RouteGlobe>) : null))
      .catch(() => null)
      .then((data) => {
        cache.set(key, data);
        if (live) setGlobe({ key, data });
      });
    return () => { live = false; };
  }, [key]);

  const data = globe?.key === key ? globe.data : null;
  const route = data?.routes[0];
  const legs = (offer.route ?? []).map((c) => route?.points.find((p) => p.code === c)?.name ?? c).join(" → ");
  return (
    <Card live className="flex flex-col gap-4 sm:flex-row sm:items-center lg:flex-col xl:flex-row">
      <div className="mx-auto aspect-square w-full max-w-[200px] shrink-0">
        {data && route ? (
          <svg viewBox={`0 0 ${data.size} ${data.size}`} className="w-full" role="img" aria-label={`Route ${legs}, ${route.km.toLocaleString("en")} km`}>
            <path d={data.sphere} fill="var(--inset)" stroke="var(--line)" />
            <path d={data.graticule} fill="none" stroke="var(--separator)" strokeWidth={0.5} />
            <path d={data.land} fill="color-mix(in srgb, var(--label-2) 30%, transparent)" stroke="var(--label-3)" strokeWidth={0.3} />
            <path key={key} d={route.d} pathLength={1} fill="none" stroke="var(--live)" strokeWidth={1.6}
              strokeDasharray={1} className="motion-safe:animate-[draw_1.2s_ease-out]" />
            {route.points.map((p, i) => {
              const stop = i > 0 && i < route.points.length - 1;
              return (
                <g key={p.code}>
                  <rect x={p.x - 2.5} y={p.y - 2.5} width={5} height={5} fill={stop ? "var(--watch)" : "var(--live)"} />
                  <text x={p.x} y={stop ? p.y + 13 : p.y - 7} textAnchor="middle" className="fill-label font-mono text-[9px]">{p.code}</text>
                </g>
              );
            })}
          </svg>
        ) : (
          <div className="hud-label grid size-full place-items-center rounded-full border border-line text-center text-label-3">
            {globe?.key === key ? "No map for this route" : "Plotting…"}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1 space-y-2">
        <p className="hud-label flex items-center gap-1.5 text-live"><Plane size={12} aria-hidden /> Flight preview</p>
        <p className="num text-xl font-semibold">{(offer.route ?? []).join(" → ")}</p>
        <p className="text-sm text-label-2">{offer.title} · {legs}</p>
        <dl className="grid grid-cols-2 gap-px bg-separator">
          {[
            ["Distance", route ? `${route.km.toLocaleString("en")} km` : "—"],
            ["Duration", minutes(offer.duration_min)],
            ["Stops", offer.stops ? String(offer.stops) : "Nonstop"],
            ["Departs", when(offer.start)],
          ].map(([k, v]) => (
            <div key={k} className="bg-black px-2 py-1.5">
              <dt className="hud-label text-label-3">{k}</dt>
              <dd className="num text-sm">{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Card>
  );
}
