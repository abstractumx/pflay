"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Navigation, Plane, QrCode } from "lucide-react";
import { ScrambleText, Scope, useNow } from "@/components/hud";
import { icons } from "@/components/icons";
import ActionQueue from "@/components/ActionQueue";
import AlertTicker from "@/components/AlertTicker";
import FreeTime from "@/components/FreeTime";
import PhaseRail from "@/components/PhaseRail";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { estimate, liveCards, trip, type LiveCard } from "@/lib/data";
import { euro, percent } from "@/lib/format";
import { tripTotals, useTrip } from "@/lib/store";
import { appleMaps, ete, gates, places, sched } from "@/lib/schedule";
import { haptic } from "@/lib/haptics";

// Live trip dashboard. Spec: product doc §5.1.
// Order: what is happening (countdown, next target, live status), what to do (actions),
// then the detail behind each (phase rail, connections and free time).
export default function CommandCenter() {
  const { nodes, gate } = useTrip();
  const [expanded, setExpanded] = useState<string | null>(null);
  const moved = gate === "B42";

  // Everything below is derived from the Journey Timeline's nodes.
  const totals = tripTotals(nodes, estimate);
  const cards: LiveCard[] = useMemo(() => liveCards.map((c) => {
    if (c.id === "flight" && moved) return { ...c, impact: `Gate moved to B42 · +${gates.B42.walkMin - gates.B38.walkMin} min walk · boarding unchanged`, source: "Cirium · just now" };
    if (c.id === "cost") return {
      ...c, primary: euro(totals.spent), impact: `${percent(totals.variance)} vs ${euro(estimate)} estimate`,
      status: Math.abs(totals.variance) < 0.05 ? "onTime" : "watch", source: "Journey timeline · live",
    };
    return c;
  }), [moved, totals.spent, totals.variance]);

  return (
    <>
    <AlertTicker />
    <div className="space-y-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.4fr_1fr]">
        <header className="space-y-5">
          <div className="space-y-1">
            <p className="hud-label text-label-3">OP-0412 · Leg 02/05 · Status <span className="text-on-time">Active</span></p>
            <h1 className="font-display text-5xl font-bold uppercase tracking-[0.04em]">{trip.name}</h1>
          </div>
          <RouteStrip />
          <Countdown />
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

      <section className="space-y-3">
        <SectionLabel code="01">Live status</SectionLabel>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
          {cards.map((card) => (
            <LiveCardView key={card.id} card={card} expanded={expanded === card.id}
              onToggle={() => { haptic("selection"); setExpanded(expanded === card.id ? null : card.id); }} />
          ))}
        </div>
      </section>

      <ActionQueue />

      <PhaseRail />

      <FreeTime />
    </div>
    </>
  );
}

function RouteStrip() {
  return (
    <div className="space-y-2">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="num text-2xl font-semibold">MXP</p>
          <p className="hud-label text-label-3">45.63N 008.72E</p>
        </div>
        <div className="relative mb-3 h-px flex-1 bg-[repeating-linear-gradient(90deg,var(--line)_0_6px,transparent_6px_10px)]">
          <Plane size={14} className="absolute -top-[7px] left-0 rotate-45 text-live" aria-hidden />
          <span className="hud-label absolute -top-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-label-3">6,437 km · ETE {ete}</span>
        </div>
        <div className="text-right">
          <p className="num text-2xl font-semibold">JFK</p>
          <p className="hud-label text-label-3">40.64N 073.78W</p>
        </div>
      </div>
    </div>
  );
}

function Countdown() {
  const now = useNow(100);
  const [boardingAt, setBoardingAt] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setBoardingAt(Date.now() + trip.boardingInMinutes * 60_000), 0);
    return () => clearTimeout(t);
  }, []);
  const ms = now && boardingAt ? Math.max(0, boardingAt - now.getTime()) : null;
  const hh = ms === null ? "-" : String(Math.floor(ms / 3_600_000));
  const mm = ms === null ? "--" : String(Math.floor((ms % 3_600_000) / 60_000)).padStart(2, "0");
  const ss = ms === null ? "--" : String(Math.floor((ms % 60_000) / 1000)).padStart(2, "0");
  const d = ms === null ? "-" : String(Math.floor((ms % 1000) / 100));

  return (
    <div className="relative inline-flex items-end gap-4 px-5 py-3">
      {/* reticle corners */}
      <span aria-hidden className="absolute left-0 top-0 size-4 border-l border-t border-live" />
      <span aria-hidden className="absolute right-0 top-0 size-4 border-r border-t border-live" />
      <span aria-hidden className="absolute bottom-0 left-0 size-4 border-b border-l border-live" />
      <span aria-hidden className="absolute bottom-0 right-0 size-4 border-b border-r border-live" />
      <div>
        <p className="hud-label text-label-2">T− Boarding</p>
        <p className="num text-6xl font-medium leading-none text-live" aria-label={`Boarding in ${hh} hours ${mm} minutes ${ss} seconds`}>
          {hh}:{mm}:{ss}<span className="text-3xl text-live/60">.{d}</span>
        </p>
      </div>
      <div className="hud-label space-y-0.5 pb-1 text-label-3">
        <p>Gate close {sched.gateClose}</p>
        <p>Dep {sched.departure} LCL</p>
      </div>
    </div>
  );
}

function LiveCardView({ card, expanded, onToggle }: { card: LiveCard; expanded: boolean; onToggle: () => void }) {
  const Icon = icons[card.icon];
  return (
    <button onClick={onToggle} aria-expanded={expanded}
      className={`glass p-4 text-left transition-colors hover:bg-white/[0.035] ${card.live ? "live" : ""} ${expanded ? "col-span-2" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="hud-label flex items-center gap-2 text-label-2">
          <Icon size={13} aria-hidden className={card.live ? "text-live" : ""} /> {card.title}
        </span>
        <StatusPill status={card.status} />
      </div>
      <p className="num mt-3 text-xl uppercase"><ScrambleText text={card.primary} /></p>
      <p className={`mt-1 text-[15px] leading-snug text-label-2 ${expanded ? "" : "line-clamp-2"}`}>{card.impact}</p>
      {expanded && (
        <dl className="mt-3 space-y-1.5 border-t border-separator pt-3 font-mono text-xs uppercase">
          {card.detail.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4">
              <dt className="text-label-3">{k}</dt>
              <dd className="text-right">{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <p className="mt-3 font-mono text-[10px] uppercase tracking-wider text-label-3">SRC {card.source}</p>
    </button>
  );
}
