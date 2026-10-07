"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { Navigation, Plane, QrCode } from "lucide-react";
import { ScrambleText, Scope } from "@/components/hud";
import { icons } from "@/components/icons";
import ActionQueue from "@/components/ActionQueue";
import BusinessPurpose from "@/components/BusinessPurpose";
import AlertTicker from "@/components/AlertTicker";
import FreeTime from "@/components/FreeTime";
import Oculus from "@/components/Oculus";
import PhaseRail from "@/components/PhaseRail";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { flight, type LiveCard, type Status } from "@/lib/data";
import { useLiveCards } from "@/lib/live";
import { useTrip } from "@/lib/store";
import { useLens } from "@/lib/lens";
import { appleMaps, arrival, connections, duration, ete, gates, places, route, routeKm, sched } from "@/lib/schedule";
import { haptic } from "@/lib/haptics";

// Live trip dashboard and the app's hub. Spec: product doc §5.1.
// Order: what is happening (flight status, next target, live status; the boarding countdown is in the HUD bar), every
// sector at once through the Personal / Business lens (Oculus), where the trip stands (phase rail), what to do
// (actions, split by the lens), the business purpose (Business view), then connections and free time.
export default function CommandCenter() {
  const { gate } = useTrip();
  const { lens } = useLens();
  const [expanded, setExpanded] = useState<string | null>(null);
  const moved = gate === "B42";
  const cards = useLiveCards();

  return (
    <>
    <AlertTicker />
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <header className="space-y-5">
          <FlightStatus status={cards.find((c) => c.id === "flight")!.status} gate={gate} moved={moved} />
          <RouteStrip />
        </header>

        <Card live className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="hud-label text-label-2">Target · Next action</span>
            <StatusPill status="info" text="Priority 1" />
          </div>
          <div className="flex items-center gap-4">
            <div className="w-36 shrink-0">
              <Scope
                targets={[
                  moved
                    ? { label: "GATE B42", detail: "412M · 047°", bearing: 47, range: 0.78 }
                    : { label: "GATE B38", detail: "326M · 332°", bearing: 332, range: 0.62 },
                  { label: "LOUNGE", detail: "YOU · 0M", bearing: 210, range: 0.08, color: "var(--label-2)" },
                ]}
              />
            </div>
            <div className="min-w-0 flex-1 space-y-3">
              <p className="font-display text-4xl font-bold uppercase tracking-[0.05em]">
                Gate <ScrambleText text={gate} className="text-live" />
              </p>
              <dl className="grid grid-cols-2 gap-px bg-separator">
                {[
                  ["Dist", `${gates[gate].distanceM} m`],
                  ["Brg", gates[gate].bearing],
                  ["Walk", `${gates[gate].walkMin} min`],
                  ["Board", sched.boarding],
                ].map(([k, v]) => (
                  <div key={k} className="bg-black px-2 py-1.5">
                    <dt className="hud-label text-label-3">{k}</dt>
                    <dd className="num"><ScrambleText text={v} /></dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
          <div className="mt-auto flex gap-2">
            <a href={appleMaps(places.gate(gate), "walk", places.lounge)} target="_blank" rel="noopener noreferrer" onClick={() => haptic("light")}
              className="hud-label flex flex-1 items-center justify-center gap-2 bg-live py-3 text-[11px]! font-bold text-black hover:brightness-110">
              <Navigation size={14} aria-hidden /> Navigate
            </a>
            <Link href="/wallet" onClick={() => haptic("light")}
              className="hud-label flex flex-1 items-center justify-center gap-2 border border-live/50 py-3 text-[11px]! text-live hover:bg-live/10">
              <QrCode size={14} aria-hidden /> Boarding pass
            </Link>
          </div>
        </Card>
      </div>

      <section className="space-y-2">
        <SectionLabel code="01">Live status</SectionLabel>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {cards.map((card) => (
            <LiveCardView key={card.id} card={card} expanded={expanded === card.id}
              onToggle={() => { haptic("selection"); setExpanded(expanded === card.id ? null : card.id); }} />
          ))}
        </div>
      </section>

      <Oculus />

      <PhaseRail />

      <ActionQueue />

      {lens === "business" && <BusinessPurpose />}

      <FreeTime />
    </div>
    </>
  );
}

// The flight's status only: no trip title, just what the traveller needs to act on.
function FlightStatus({ status, gate, moved }: { status: Status; gate: string; moved: boolean }) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="num text-4xl font-semibold">{flight.number}</h1>
        <StatusPill status={status} text={`${flight.status} · delay risk ${flight.delayRiskPct}%`} />
      </div>
      <dl className="hud-label flex flex-wrap gap-x-5 gap-y-1 text-label-3">
        {[
          ["Gate", <><ScrambleText text={gate} className="text-live" />{moved && " · moved"}</>],
          ["Dep", `${sched.departure} MXP`],
          ["Arr", `${arrival} JFK`],
        ].map(([k, v]) => (
          <div key={k as string} className="flex gap-1.5">
            <dt>{k}</dt>
            <dd className="text-label">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

// Flight track: origin, any connection hubs with their layover, destination.
function RouteStrip() {
  const { stops, hops } = route;
  const nonstop = hops.length === 1;
  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between gap-3">
        {stops.map((stop, i) => {
          const edge = i === 0 || i === stops.length - 1;
          const c = connections[i - 1];
          return (
            <Fragment key={stop.code}>
              {i > 0 && (
                <div className="relative mb-3 h-px min-w-16 flex-1 bg-[repeating-linear-gradient(90deg,var(--line)_0_6px,transparent_6px_10px)]">
                  {i === 1 && <Plane size={14} className="absolute -top-[7px] left-0 rotate-45 text-live" aria-hidden />}
                  <span className="hud-label absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-label-3">
                    {nonstop ? `${routeKm.toLocaleString("en-US")} km · ETE ${ete}` : hops[i - 1].flight}
                  </span>
                </div>
              )}
              <div className={i === stops.length - 1 ? "text-right" : edge ? "" : "text-center"}>
                <p className={`num font-semibold ${edge ? "text-2xl" : "text-lg text-label-2"}`}>{stop.code}</p>
                {edge ? (
                  <p className="hud-label whitespace-nowrap text-label-3">{stop.coords}</p>
                ) : (
                  <p className={`hud-label whitespace-nowrap ${c.tight ? "text-watch" : "text-label-3"}`}>
                    Arr {c.arr} · {duration(c.layoverMin)}{c.tight ? " tight" : ""}
                  </p>
                )}
              </div>
            </Fragment>
          );
        })}
      </div>
      <p className="hud-label text-label-3">
        {nonstop
          ? `Nonstop · ${hops[0].flight} · no connecting flight`
          : `${connections.length} connection${connections.length > 1 ? "s" : ""} · ${connections
              .map((c) => `${c.stop.code} ${c.stop.terminal} → ${c.flight} dep ${c.dep}`).join(" · ")} · ${routeKm.toLocaleString("en-US")} km · ETE ${ete}`}
      </p>
    </div>
  );
}


function LiveCardView({ card, expanded, onToggle }: { card: LiveCard; expanded: boolean; onToggle: () => void }) {
  const Icon = icons[card.icon];
  return (
    <button onClick={onToggle} aria-expanded={expanded}
      title={`SRC ${card.source}`}
      className={`glass px-3 py-2.5 text-left transition-colors hover:bg-white/[0.035] ${card.live ? "live" : ""} ${expanded ? "col-span-2" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="hud-label flex min-w-0 items-center gap-1.5 truncate text-label-2">
          <Icon size={12} aria-hidden className={card.live ? "text-live" : ""} /> {card.title}
        </span>
        <StatusPill status={card.status} />
      </div>
      <p className="num mt-1.5 text-base leading-tight uppercase"><ScrambleText text={card.primary} /></p>
      <p className={`mt-0.5 text-[13px] leading-snug text-label-2 ${expanded ? "" : "truncate"}`}>{card.impact}</p>
      {expanded && (<>
        <dl className="mt-2 space-y-1 border-t border-separator pt-2 font-mono text-xs uppercase">
          {card.detail.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="text-label-3">{k}</dt>
              <dd className="text-right">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-2 font-mono text-[10px] uppercase tracking-wider text-label-3">SRC {card.source}</p>
      </>)}
    </button>
  );
}
