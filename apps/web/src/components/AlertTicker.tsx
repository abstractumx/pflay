"use client";

import Link from "next/link";
import { X } from "lucide-react";
import { useTrip, type Alert } from "@/lib/store";

// Scrolling alert strip on top of the dashboard. Alerts come from the store and leave it
// once acknowledged or stale; the strip collapses away when none is left.
export default function AlertTicker() {
  const { alerts, clearAlert } = useTrip();
  const open = alerts.some((a) => !a.leaving);
  const critical = alerts.some((a) => a.level === "critical" && !a.leaving);
  const tone = critical ? "var(--critical)" : "var(--watch)";

  const items = (dup: boolean) => alerts.map((a) => (
    <Item key={`${a.id}${dup ? "-dup" : ""}`} alert={a} dup={dup} onClear={() => clearAlert(a.id)} />
  ));

  return (
    <div aria-hidden={!open} inert={!open}
      className={`grid transition-[grid-template-rows,opacity] duration-500 ease-out ${open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
      <div className="min-h-0 overflow-hidden">
        <div role="status" className="glass ticker mb-6 flex items-stretch" style={{ ["--b" as string]: tone, borderColor: `color-mix(in srgb, ${tone} 40%, transparent)` }}>
          <span className="hud-label flex shrink-0 items-center gap-1.5 px-3 text-black" style={{ background: tone }}>
            <span className="blink size-1.5 bg-black" aria-hidden /> Alert{alerts.length > 1 ? `s ${alerts.length}` : ""}
          </span>
          <div className="min-w-0 flex-1 overflow-hidden py-2.5 [mask-image:linear-gradient(90deg,transparent,#000_24px,#000_calc(100%-24px),transparent)]">
            <div className="ticker-track flex" style={{ ["--ticker-s" as string]: `${Math.max(1, alerts.length) * 22}s` }}>
              {items(false)}
              {items(true)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Item({ alert, dup, onClear }: { alert: Alert; dup: boolean; onClear: () => void }) {
  const color = alert.level === "critical" ? "text-critical" : "text-watch";
  return (
    <span data-dup={dup || undefined} aria-hidden={dup || undefined}
      className={`flex shrink-0 items-center gap-4 pl-6 pr-10 transition-opacity duration-500 ${alert.leaving ? "opacity-0" : ""}`}>
      <span className={`whitespace-nowrap font-mono text-xs uppercase tracking-wide ${color}`}>{alert.text}</span>
      <Link href={alert.href} onClick={onClear} tabIndex={dup ? -1 : undefined} className="hud-label whitespace-nowrap text-live">On timeline →</Link>
      <button onClick={onClear} tabIndex={dup ? -1 : undefined} aria-label="Dismiss alert" className="text-label-2 hover:text-label">
        <X size={14} />
      </button>
      <span className="text-label-3" aria-hidden>{"///"}</span>
    </span>
  );
}
