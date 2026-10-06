"use client";

import { useEffect, useState } from "react";
import Combobox from "@/components/Combobox";
import { api, type Station } from "@/lib/api";
import { account } from "@/lib/profile";

// Train From / To: picks a station from the directory (/v1/stations), never free text. Aliases and codes
// match ("Milan Central", "MI Centrale", "8301700") but the box commits the canonical station.
// Home (profile) and recent stations sit at the top; a missing station can be reported as a data gap.
const known = new Map<string, Station>();
const RECENT_KEY = "aether.recentStations";

function recentIds(): string[] {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

function remember(id: string) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify([id, ...recentIds().filter((x) => x !== id)].slice(0, 5)));
  } catch { /* storage unavailable: recents are a convenience */ }
}

async function resolve(id: string): Promise<Station | undefined> {
  if (known.has(id)) return known.get(id);
  const s = await api.station(id).catch(() => undefined);
  if (s) known.set(s.id, s);
  return s;
}

export const stationLabel = (s: Station) => s.name;

export default function StationPicker({ label, value, onChange }: { label: string; value: string; onChange: (id: string) => void }) {
  const [picked, setPicked] = useState<Station | undefined>(known.get(value));
  const [idle, setIdle] = useState<Station[]>([]);
  const [requested, setRequested] = useState<string | null>(null);

  // Name of the preset station, and the home + recent list, resolved once.
  useEffect(() => {
    let live = true;
    const ids = [...new Set([account.homeStation, ...recentIds()])];
    Promise.all([value ? resolve(value) : undefined, ...ids.map(resolve)]).then(([current, ...list]) => {
      if (!live) return;
      if (current) setPicked(current);
      setIdle(list.filter(Boolean) as Station[]);
    });
    return () => { live = false; };
  }, [value]);

  const current = picked?.id === value ? picked : known.get(value);
  const code = (s: Station) => s.uic ?? Object.values(s.codes)[0] ?? "";
  return (
    <Combobox<Station>
      label={label}
      display={current ? current.name : ""}
      placeholder="Station, city or code"
      search={(q) => api.stations(q)}
      idle={idle}
      optionKey={(s) => s.id}
      onPick={(s) => { known.set(s.id, s); setPicked(s); remember(s.id); onChange(s.id); }}
      noMatch={(q) => requested === q ? (
        <span className="text-on-time">Request sent: we&apos;ll add “{q}” if a feed lists it.</span>
      ) : (
        <span className="flex flex-wrap items-center gap-2">
          Not in the station directory.
          <button type="button" onMouseDown={(e) => { e.preventDefault(); api.requestStation(q).then(() => setRequested(q)).catch(() => undefined); }}
            className="border border-line px-1.5 py-0.5 text-live hover:border-live">Request station</button>
        </span>
      )}
      renderOption={(s) => (
        <>
          <span className="min-w-0 flex-1 truncate">
            {s.name}
            {s.id === account.homeStation && <span className="hud-label ml-2 text-live">Home</span>}
          </span>
          <span className="hud-label shrink-0 text-label-3">{[s.city, s.country, code(s)].filter(Boolean).join(" · ")}</span>
        </>
      )}
    />
  );
}
