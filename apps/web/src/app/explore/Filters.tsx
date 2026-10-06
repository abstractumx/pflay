"use client";

import { Card } from "@/components/ui";

// One filter bar for every Explore mode, always right under the search form:
// Sort first, then chip groups, then on/off toggles and ranges. Same order and look in every mode.

export function FilterBar({ children }: { children: React.ReactNode }) {
  return (
    <Card className="flex flex-wrap items-center gap-x-5 gap-y-3" >
      {children}
    </Card>
  );
}

const chipClass = (on: boolean) => `hud-label border px-2 py-1 ${on ? "border-live text-live" : "border-line text-label-2 hover:text-label"}`;

export function SortGroup<T extends string>({ options, value, onChange }: { options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="hud-label text-label-3">Sort</span>
      <div role="radiogroup" aria-label="Sort" className="flex border border-line p-0.5">
        {options.map((s) => (
          <button key={s} role="radio" aria-checked={value === s} onClick={() => onChange(s)}
            className={`hud-label px-2.5 py-1.5 ${value === s ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>{s}</button>
        ))}
      </div>
    </div>
  );
}

// Toggle chips over a list of values; an empty pick means no filter. Hidden when there is nothing to choose.
export function ChipGroup({ label, values, picked, onChange, single }: {
  label: string; values: string[]; picked: string[]; onChange: (v: string[]) => void; single?: boolean;
}) {
  if (values.length < 2) return null;
  const flip = (v: string) => onChange(picked.includes(v) ? picked.filter((x) => x !== v) : single ? [v] : [...picked, v]);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="hud-label mr-0.5 text-label-3">{label}</span>
      {values.map((v) => <button key={v} aria-pressed={picked.includes(v)} onClick={() => flip(v)} className={chipClass(picked.includes(v))}>{v}</button>)}
    </div>
  );
}

// Pick one of a few fixed options (e.g. stops: Any, ≤1, Nonstop).
export function OptionGroup<T extends string | number>({ label, options, value, onChange }: {
  label: string; options: readonly (readonly [string, T])[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="hud-label mr-0.5 text-label-3">{label}</span>
      {options.map(([l, v]) => <button key={l} aria-pressed={value === v} onClick={() => onChange(v)} className={chipClass(value === v)}>{l}</button>)}
    </div>
  );
}

export function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return <button aria-pressed={on} onClick={() => onChange(!on)} className={chipClass(on)}>{label}</button>;
}

export function RangeFilter({ label, value, max, display, onChange }: {
  label: string; value: number; max: number; display: string; onChange: (v: number) => void;
}) {
  return (
    <label className="flex min-w-48 flex-1 items-center gap-2 sm:max-w-72">
      <span className="hud-label shrink-0 text-label-3">{label}</span>
      <input type="range" min={0} max={max || 1} value={value} onChange={(e) => onChange(Number(e.target.value))} className="min-w-0 flex-1 accent-[var(--live)]" />
      <span className="num shrink-0 text-sm">{display}</span>
    </label>
  );
}
