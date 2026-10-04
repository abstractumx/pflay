"use client";

import { useMemo, useState } from "react";
import { Clock, Leaf, Sparkles, WandSparkles } from "lucide-react";
import { Card, SectionLabel, StatusPill } from "@/components/ui";
import { fares, octoberPrices } from "@/lib/data";
import { euro } from "@/lib/format";
import Link from "next/link";
import { haptic } from "@/lib/haptics";
import { useTrip } from "@/lib/store";

const modes = ["All", "Flights", "Hotels", "Trains", "Cars", "Events"] as const;
const sorts = ["Best", "True price", "Greenest"] as const;

// Search and results. Spec: product doc §5.2–5.3.
export default function Explore() {
  const [query, setQuery] = useState("Milan to New York, late Oct, 2 nights");
  const [mode, setMode] = useState<(typeof modes)[number]>("Flights");
  const [day, setDay] = useState(21);
  const [sort, setSort] = useState<(typeof sorts)[number]>("Best");

  const ranked = useMemo(() => [...octoberPrices].sort((a, b) => a - b), []);
  const sorted = useMemo(() => {
    if (sort === "True price") return [...fares].sort((a, b) => a.fare + a.extras - (b.fare + b.extras));
    if (sort === "Greenest") return [...fares].sort((a, b) => a.co2 - b.co2);
    return fares;
  }, [sort]);

  return (
    <div className="space-y-6">
      <label className="flex items-center gap-3 border border-line bg-white/[0.02] px-4 py-3.5 font-mono text-sm focus-within:border-live">
        <Sparkles size={16} className="text-live" aria-hidden />
        <span className="sr-only">Search</span>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Where to?"
          className="flex-1 bg-transparent outline-none placeholder:text-label-3" />
      </label>

      <Segmented options={modes} value={mode} onChange={setMode} label="Mode" />

      {mode === "Events" && <EventsMode />}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_1.15fr]">
        <div className="space-y-6">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <SectionLabel>October · price calendar</SectionLabel>
              <StatusPill status="watch" text="Likely to rise" />
            </div>
            <div className="grid grid-cols-7 gap-1">
              {octoberPrices.map((price, i) => {
                const cheapness = 1 - ranked.indexOf(price) / octoberPrices.length;
                return (
                  <button
                    key={i}
                    onClick={() => { haptic("selection"); setDay(i + 1); }}
                    aria-pressed={day === i + 1}
                    aria-label={`October ${i + 1}, ${euro(price)}`}
                    className={`rounded-[2px] py-1.5 text-center transition ${day === i + 1 ? "ring-2 ring-accent" : ""}`}
                    style={{ background: `color-mix(in srgb, var(--accent) ${8 + 40 * cheapness}%, transparent)` }}
                  >
                    <span className="block text-xs font-semibold">{i + 1}</span>
                    <span className="num block text-[10px] text-label-2">€{price}</span>
                  </button>
                );
              })}
            </div>
            <p className="font-mono text-[11px] uppercase text-label-2">
              Brighter = cheaper. Forecast: Oct {day} likely +€40 within 5 days (70% confidence).
            </p>
          </Card>

          <Card live className="flex items-start gap-3">
            <WandSparkles className="mt-0.5 shrink-0 text-live" aria-hidden />
            <div>
              <p className="hud-label text-live">Smart alternative · Model v0.3</p>
              <p>Fly Oct 14: arrive same time, 33% cheaper, better on-time record.</p>
            </div>
          </Card>
        </div>

        <section className="space-y-3">
          <Segmented options={sorts} value={sort} onChange={setSort} label="Sort" />
          {sorted.map((f) => (
            <Card key={f.id} className="space-y-2">
              <div className="flex items-center gap-2">
                <p className="font-semibold">{f.airline}</p>
                {f.tag && <StatusPill status="info" text={f.tag} />}
                <p className="num ml-auto text-2xl font-medium">{euro(f.fare + f.extras)}</p>
              </div>
              <p>{f.times} · {f.duration} · {f.stops}</p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                <span className="flex items-center gap-1 text-carbon"><Leaf size={14} aria-hidden /> {f.co2} kg</span>
                <span className="flex items-center gap-1"><Clock size={14} aria-hidden /> {f.reliability}% on time</span>
                <span className="ml-auto text-label-2">{f.extras ? `incl. €${f.extras} bag + seat` : "bag + seat included"}</span>
              </div>
            </Card>
          ))}
        </section>
      </div>
    </div>
  );
}

function Segmented<T extends string>({ options, value, onChange, label }: {
  options: readonly T[]; value: T; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex border border-line p-0.5">
      {options.map((o) => (
        <button key={o} role="radio" aria-checked={value === o}
          onClick={() => { haptic("selection"); onChange(o); }}
          className={`hud-label flex-1 px-2 py-2 transition ${value === o ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>
          {o}
        </button>
      ))}
    </div>
  );
}

// Events sit beside Hotels, Trains and Cars. Aether records events on the trip; it does not sell tickets.
function EventsMode() {
  const { nodes } = useTrip();
  const events = nodes.filter((n) => n.type === "event" && !n.deleted);
  return (
    <Card className="flex flex-wrap items-center gap-4">
      <div className="min-w-0 flex-1">
        <p className="hud-label text-live">Events on this trip · {events.length}</p>
        <p className="text-sm text-label-2">Social meetings, restaurants, shows, tours and more, logged as Journey Timeline nodes. Cash goes to Activities, Food or Transport; people become encounters.</p>
      </div>
      <Link href="/trips/events" className="hud-label bg-live px-3 py-2 font-bold text-black">Open Events</Link>
    </Card>
  );
}
