"use client";

import { useState } from "react";
import { Card, SectionLabel } from "@/components/ui";
import { atlasYears as years, daysByCountry, flightsFor, regionStats, visitsFor, type AtlasYear } from "@/lib/atlas";
import { haptic } from "@/lib/haptics";
import { MAP_H, MAP_W, type CountryPath } from "@/lib/worldmap";

const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

// Travel Atlas. Spec: product doc §5.10.
export default function Atlas({ paths }: { paths: CountryPath[] }) {
  const [year, setYear] = useState<AtlasYear>("2026");
  const [selected, setSelected] = useState<string | null>(null);

  const visits = visitsFor(year);
  const atlas = regionStats(visits);
  const countries = daysByCountry(visits);

  const peak = Math.max(1, ...atlas.flatMap((r) => r.daysByMonth));
  const visited = atlas.reduce((s, r) => s + r.visited, 0);
  const total = atlas.reduce((s, r) => s + r.total, 0);
  const days = atlas.flatMap((r) => r.daysByMonth).reduce((a, b) => a + b, 0);

  return (
    <div className="space-y-6">
      <div role="radiogroup" aria-label="Year" className="flex max-w-md border border-line p-0.5">
        {years.map((y) => (
          <button key={y} role="radio" aria-checked={year === y} onClick={() => { haptic("selection"); setYear(y); setSelected(null); }}
            className={`hud-label flex-1 py-2 ${year === y ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>
            {y}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat value={`${visited}`} label={`of ${total} countries`} />
        <Stat value={`${days}`} label="days abroad" />
        <Stat value={`${flightsFor(year)}`} label="flights" />
      </div>

      <WorldMap paths={paths} countries={countries} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.6fr_1fr]">
        <Card className="space-y-3">
          <SectionLabel>Days per region, by month</SectionLabel>
          <div className="grid grid-cols-[minmax(5.5rem,auto)_repeat(12,minmax(0,1fr))] items-center gap-1">
            <span />
            {monthNames.map((m) => (
              <span key={m} className="text-center text-[11px] text-label-2">{m.slice(0, 3)}</span>
            ))}
            {atlas.map((r) => (
              <Row key={r.id} name={r.name} days={r.daysByMonth} peak={peak}
                onPick={(m, d) => { haptic("selection"); setSelected(`${r.name}, ${monthNames[m]}: ${d} days`); }} />
            ))}
          </div>
          <div className="flex items-center gap-2 pt-1 text-xs text-label-2">
            Fewer days
            {[0.2, 0.4, 0.6, 0.8, 1].map((o) => (
              <span key={o} className="size-3.5 rounded-[1px]" style={{ background: `color-mix(in srgb, var(--accent) ${o * 100}%, transparent)` }} />
            ))}
            More days
          </div>
          <p role="status" className="min-h-6 text-sm">{selected ?? <span className="text-label-3">Tap a cell for details</span>}</p>
        </Card>

        <Card className="space-y-4">
          <SectionLabel>Countries visited</SectionLabel>
          {atlas.map((r) => (
            <div key={r.id} className="space-y-1.5">
              <div className="flex justify-between">
                <span>{r.name}</span>
                <span className="num">{r.visited} / {r.total}</span>
              </div>
              <div className="h-1.5 overflow-hidden bg-inset" role="progressbar"
                aria-valuenow={r.visited} aria-valuemax={r.total} aria-label={`${r.name} countries visited`}>
                <div className="h-full bg-live origin-left motion-safe:animate-[fill_1s_ease-out]" style={{ width: `${(r.visited / r.total) * 100}%` }} />
              </div>
            </div>
          ))}
        </Card>
      </div>
      <p className="text-sm text-label-3">Illustrative sample data</p>
    </div>
  );
}

function WorldMap({ paths, countries }: { paths: CountryPath[]; countries: Map<string, { name: string; days: number }> }) {
  const [focus, setFocus] = useState<string | null>(null);
  const peak = Math.max(1, ...[...countries.values()].map((c) => c.days));
  const shown = focus ? countries.get(focus) : undefined;
  const pick = (id: string) => { if (id !== focus) haptic("selection"); setFocus(id); };

  return (
    <Card className="space-y-3">
      <SectionLabel code={`${countries.size} visited`}>World coverage</SectionLabel>
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className="block h-auto w-full" role="group" aria-label="World map of visited countries">
        {paths.map((c) => {
          const v = countries.get(c.id);
          if (!v) return <path key={c.id} d={c.d} fill="var(--inset)" stroke="var(--line)" strokeWidth={0.5} aria-hidden />;
          return (
            <path
              key={c.id}
              d={c.d}
              role="button"
              tabIndex={0}
              aria-label={`${v.name}: ${v.days} days`}
              onMouseEnter={() => pick(c.id)}
              onFocus={() => pick(c.id)}
              onClick={() => pick(c.id)}
              stroke={focus === c.id ? "var(--live)" : "var(--line)"}
              strokeWidth={focus === c.id ? 1.5 : 0.5}
              className="cursor-pointer outline-none motion-safe:transition-[fill]"
              style={{ fill: `color-mix(in srgb, var(--accent) ${Math.round(25 + 75 * (v.days / peak))}%, transparent)` }}
            />
          );
        })}
      </svg>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="min-h-6 text-sm">
          {shown ? <><span>{shown.name}</span> <span className="num text-label-2">· {shown.days} days</span></> : <span className="text-label-3">Hover or tap a highlighted country</span>}
        </p>
        <div className="flex items-center gap-2 text-xs text-label-2">
          Fewer days
          {[0.25, 0.44, 0.63, 0.81, 1].map((o) => (
            <span key={o} className="size-3.5 rounded-[1px]" style={{ background: `color-mix(in srgb, var(--accent) ${o * 100}%, transparent)` }} />
          ))}
          More days
        </div>
      </div>
    </Card>
  );
}

function Row({ name, days, peak, onPick }: { name: string; days: number[]; peak: number; onPick: (m: number, d: number) => void }) {
  return (
    <>
      <span className="truncate pr-2 text-sm">{name}</span>
      {days.map((d, m) => (
        <button
          key={m}
          disabled={d === 0}
          onClick={() => onPick(m, d)}
          aria-label={`${name}, ${monthNames[m]}: ${d} days`}
          className="aspect-square rounded-[1px] transition hover:scale-110 disabled:hover:scale-100"
          style={{
            background: d === 0 ? "var(--inset)" : `color-mix(in srgb, var(--accent) ${20 + 80 * (d / peak)}%, transparent)`,
          }}
        />
      ))}
    </>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <Card>
      <p className="num text-3xl font-medium">{value}</p>
      <p className="text-sm text-label-2">{label}</p>
    </Card>
  );
}
