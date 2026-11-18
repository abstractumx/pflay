"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, Circle, Hourglass, Minus, Tag } from "lucide-react";
import { useNow } from "@/components/hud";
import { StatusPill } from "@/components/ui";
import {
  buffer, connectionPreview, overnightPreview, status, tripGaps,
  type AbsorbGroup, type Gap, type GapStatus,
} from "@/lib/gaps";
import { haptic } from "@/lib/haptics";
import { eventMinutes, timeCost, useTrip } from "@/lib/store";
import { appleMaps, gates, places } from "@/lib/schedule";

const previews = { "This trip": tripGaps, Connection: connectionPreview, Overnight: overnightPreview } as const;
type Preview = keyof typeof previews;

const statusPill: Record<Exclude<GapStatus, "done">, { s: "onTime" | "watch" | "critical" | "info"; t: string }> = {
  safe: { s: "onTime", t: "Safe" },
  tight: { s: "watch", t: "Tight" },
  missed: { s: "critical", t: "Missed risk" },
  overnight: { s: "info", t: "Overnight" },
};

const groupOrder: AbsorbGroup[] = ["Next phase needs", "Walk and buffer", "Connection care", "Overnight"];

const hm = (min: number) => (Math.abs(min) >= 60 ? `${Math.trunc(min / 60)}h ${String(Math.abs(min) % 60).padStart(2, "0")}m` : `${min} min`);

// Connections and free time between phases. Spec: product doc §5.15.
export default function FreeTime() {
  const [preview, setPreview] = useState<Preview>("This trip");
  const gaps = previews[preview];

  return (
    <section aria-label="Connections and free time" className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="hud-label flex items-center gap-3 text-label-2">
          <span className="text-live">{"//"}</span><span className="text-label-3">05</span> Connections and free time
        </h2>
        <span className="h-px flex-1 bg-separator" aria-hidden />
        <div role="radiogroup" aria-label="Preview" className="flex border border-line p-0.5">
          {(Object.keys(previews) as Preview[]).map((p) => (
            <button key={p} role="radio" aria-checked={preview === p} onClick={() => { haptic("selection"); setPreview(p); }}
              className={`hud-label px-2.5 py-1 ${preview === p ? "bg-live/15 text-live" : "text-label-3 hover:text-label"}`}>{p}</button>
          ))}
        </div>
      </div>

      <div className="space-y-3">
        {gaps.map((g) => (g.done ? <DoneRow key={g.id} gap={g} /> : <GapCard key={`${preview}-${g.id}`} gap={g} />))}
      </div>
      <p className="font-mono text-[11px] uppercase text-label-3">
        Suggestions are actions already on the trip, never new bookings. Buffer = time left − minimum − walk.
      </p>
    </section>
  );
}

function DoneRow({ gap }: { gap: Gap }) {
  return (
    <div className="flex items-center gap-3 border border-line px-4 py-2 text-label-3">
      <Check size={13} aria-hidden />
      <span className="text-sm">{gap.from} → {gap.to}</span>
      <span className="font-mono text-[11px] uppercase">{gap.window} · used</span>
      {gap.node && <Link href={`/trips/journey#node=${gap.node}`} className="hud-label ml-auto text-live">On timeline →</Link>}
    </div>
  );
}

function GapCard({ gap: base }: { gap: Gap }) {
  const { pricing: { rates, tripType }, gate, nodes } = useTrip();
  const usedBy = nodes.filter((n) => n.event?.gapId === base.id && !n.deleted);
  // The airside gap follows the live gate: its walk time and Maps link change with it.
  const gap: Gap = base.id === "g1" ? {
    ...base, walk: gates[gate].walkMin,
    absorb: base.absorb.map((a) => a.action?.label === "Apple Maps · walk"
      ? { ...a, label: `Gate ${gate} · ${gates[gate].distanceM} m · ${gates[gate].walkMin} min walk`, action: { label: "Apple Maps · walk", href: appleMaps(places.gate(gate), "walk", places.lounge) } }
      : a),
  } : base;
  const now = useNow(1000);
  const [start, setStart] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setStart(Date.now()), 0);
    return () => clearTimeout(t);
  }, []);

  // The current gap counts down live; later gaps show their scheduled length.
  const elapsed = gap.current && now && start ? Math.max(0, (now.getTime() - start) / 1000) : 0;
  const secondsLeft = Math.max(0, gap.minutesLeft * 60 - elapsed);
  const left = Math.floor(secondsLeft / 60);
  const st = status(gap, left) as Exclude<GapStatus, "done">;
  const buf = buffer(gap, left);
  const short = st === "tight" || st === "missed";
  const color = { safe: "var(--on-time)", tight: "var(--watch)", missed: "var(--critical)", overnight: "var(--info)" }[st];

  const clock = gap.current
    ? `${String(Math.floor(secondsLeft / 3600)).padStart(2, "0")}:${String(Math.floor((secondsLeft % 3600) / 60)).padStart(2, "0")}:${String(Math.floor(secondsLeft % 60)).padStart(2, "0")}`
    : hm(gap.minutesLeft);

  return (
    <article id={`gap-${gap.id}`} className={`glass scroll-mt-16 ${gap.current ? "live" : ""}`} style={short ? { ["--b" as string]: color, borderColor: `color-mix(in srgb, ${color} 45%, transparent)` } : undefined}>
      <header className="flex flex-wrap items-start gap-3 border-b border-separator px-4 py-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{gap.from} <span className="text-label-3">→</span> {gap.to}</p>
          <p className="font-mono text-[11px] uppercase text-label-3">
            {gap.place} · {gap.window}{gap.kind === "connection" ? " · connection" : ""}
          </p>
        </div>
        {gap.node && <Link href={`/trips/journey#node=${gap.node}`} className="hud-label self-center text-live">On timeline →</Link>}
        <StatusPill status={statusPill[st].s} text={statusPill[st].t} />
      </header>

      <dl className="grid grid-cols-2 gap-px bg-separator sm:grid-cols-4">
        <Stat label={gap.current ? "Left · live" : "Left"} value={clock} color={gap.current ? "var(--live)" : undefined} icon={gap.current}
          sub={`≈ €${timeCost(gap.kind === "overnight" ? gap.minutesLeft : left, gap.kind === "overnight" ? rates.Night : rates[tripType])} of time · non-cash`} />
        <Stat label="Minimum" value={gap.minimum ? `${gap.minimum} min` : "—"} sub={gap.minimumLabel} />
        <Stat label="Walk" value={gap.walk ? `${gap.walk} min` : "—"} />
        <Stat label="Buffer" value={gap.kind === "overnight" ? "Overnight" : `${buf} min`} color={color} />
      </dl>

      {short ? (
        <div className="space-y-2 px-4 py-3">
          <p className="hud-label" style={{ color }}>Buffer short · no lounge, no exit</p>
          <div className="flex flex-wrap gap-2">
            {(gap.tightOnly ?? []).map((t) => (
              <span key={t} className="hud-label border px-2.5 py-1.5" style={{ color, borderColor: `color-mix(in srgb, ${color} 50%, transparent)` }}>{t}</span>
            ))}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-separator">
          {groupOrder.filter((g) => gap.absorb.some((a) => a.group === g)).map((group) => (
            <div key={group} className="px-4 py-2.5">
              <p className="hud-label pb-1.5 text-label-3">{group}</p>
              <ul className="space-y-1.5">
                {gap.absorb.filter((a) => a.group === group).map((a) => (
                  <li key={a.label} className="flex flex-wrap items-center gap-2">
                    {a.state === "ok" ? <Check size={13} className="text-on-time" aria-label="Done" />
                      : a.state === "todo" ? <Circle size={11} className="text-watch" aria-label="To do" />
                      : <Minus size={13} className="text-label-3" aria-label="Skip" />}
                    <span className={`flex-1 text-sm ${a.state === "skip" ? "text-label-3" : ""}`}>{a.label}</span>
                    {a.action && (a.action.href.startsWith("http") ? (
                      <a href={a.action.href} target="_blank" rel="noopener noreferrer" className="hud-label border border-live/40 px-2 py-0.5 text-live hover:bg-live/10">{a.action.label} ↗</a>
                    ) : (
                      <Link href={a.action.href} className="hud-label border border-line px-2 py-0.5 text-label-2 hover:border-live hover:text-live">{a.action.label}</Link>
                    ))}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {usedBy.length > 0 && (
        <div className="border-t border-separator px-4 py-2.5">
          <p className="hud-label pb-1.5 text-label-3">Used for · minutes used, not charged</p>
          {usedBy.map((n) => (
            <p key={n.id} className="flex items-center gap-2 text-sm">
              <Link href={`/trips/journey#node=${n.id}`} className="flex-1 hover:text-live">{n.title} · {n.event!.start}–{n.event!.end}</Link>
              <span className="num text-label-2">{eventMinutes(n)} min</span>
            </p>
          ))}
        </div>
      )}

      {st === "safe" && gap.offer && (
        <p className="flex items-center gap-2 border-t border-dashed border-line px-4 py-2 text-xs text-label-3">
          <Tag size={12} aria-hidden /> {gap.offer}
        </p>
      )}
    </article>
  );
}

function Stat({ label, value, sub, color, icon }: { label: string; value: string; sub?: string; color?: string; icon?: boolean }) {
  return (
    <div className="bg-black px-4 py-2.5">
      <dt className="hud-label flex items-center gap-1 text-label-3">{icon && <Hourglass size={10} aria-hidden />}{label}</dt>
      <dd className="num text-lg" style={{ color }}>{value}</dd>
      {sub && <p className="truncate font-mono text-[10px] uppercase text-label-3">{sub}</p>}
    </div>
  );
}
