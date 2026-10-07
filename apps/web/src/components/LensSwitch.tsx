"use client";

import { Briefcase, User } from "lucide-react";
import { lensName, useLens, type Lens } from "@/lib/lens";

const options: { id: Lens; Icon: typeof User }[] = [{ id: "personal", Icon: User }, { id: "business", Icon: Briefcase }];

// The Personal / Business switch: every sector, the nav and the Command Center follow it.
export default function LensSwitch({ compact = false }: { compact?: boolean }) {
  const { lens, setLens, forced } = useLens();
  return (
    <div role="radiogroup" aria-label="View" className={`flex border border-line p-0.5 ${compact ? "" : "w-full"}`}
      title={forced ? `This page is ${lensName[forced]} only · switching leaves it` : undefined}>
      {options.map(({ id, Icon }) => {
        const on = lens === id;
        return (
          <button key={id} role="radio" aria-checked={on} onClick={() => setLens(id)}
            className={`hud-label flex flex-1 items-center justify-center gap-1.5 py-1 ${compact ? "px-1.5" : "px-2"} ${on ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>
            <Icon size={12} aria-hidden />
            <span className={compact ? "sr-only" : ""}>{lensName[id]}</span>
          </button>
        );
      })}
    </div>
  );
}
