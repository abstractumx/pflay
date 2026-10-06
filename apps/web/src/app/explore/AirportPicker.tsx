"use client";

import { useEffect, useState } from "react";
import Combobox from "@/components/Combobox";
import type { Airport } from "@/lib/airports";

// Airport picker for Explore's From / To: search by code, city, name or alias ("Tokyo", "NYC"), pick from the list.
// The form only ever holds a code chosen from /api/airports, so a typo can't reach the search.
const known = new Map<string, Airport>();

const searchAirports = (q: string) =>
  fetch(`/api/airports?q=${encodeURIComponent(q)}`).then((r) => (r.ok ? (r.json() as Promise<Airport[]>) : []));

export default function AirportPicker({ label, value, onChange }: { label: string; value: string; onChange: (code: string) => void }) {
  const [picked, setPicked] = useState<Airport | undefined>(known.get(value));

  // Resolve the preset code (e.g. MXP) to its name once.
  useEffect(() => {
    if (!value || known.has(value)) return;
    let live = true;
    fetch(`/api/airports?code=${encodeURIComponent(value)}`)
      .then((r) => (r.ok ? (r.json() as Promise<Airport>) : undefined))
      .catch(() => undefined)
      .then((a) => {
        if (!a) return;
        known.set(a.code, a);
        if (live) setPicked(a);
      });
    return () => { live = false; };
  }, [value]);

  const current = picked?.code === value ? picked : known.get(value);
  return (
    <Combobox<Airport>
      label={label}
      display={current ? `${current.code} · ${current.name}` : value}
      placeholder="City, airport or code"
      search={searchAirports}
      optionKey={(a) => a.code}
      onPick={(a) => { known.set(a.code, a); setPicked(a); onChange(a.code); }}
      renderOption={(a) => (
        <>
          <span className="num w-9 shrink-0 font-semibold text-live">{a.code}</span>
          <span className="min-w-0 flex-1 truncate">{a.name}</span>
          <span className="hud-label shrink-0 text-label-3">{[a.city, a.country].filter(Boolean).join(" · ")}</span>
        </>
      )}
    />
  );
}
