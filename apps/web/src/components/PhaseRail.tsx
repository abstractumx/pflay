"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AlertOctagon, Check, Circle, Radio, WalletCards } from "lucide-react";
import { StatusPill } from "@/components/ui";
import { flightGapAlert } from "@/lib/gaps";
import { landingToPickupMin } from "@/lib/schedule";
import { flightPhases, railPhases, type CheckState, type Phase } from "@/lib/phases";
import { haptic } from "@/lib/haptics";
import { useTrip } from "@/lib/store";

const checkStyle: Record<CheckState, { color: string; label: string }> = {
  ok: { color: "var(--on-time)", label: "OK" },
  pending: { color: "var(--label-3)", label: "Not yet" },
  live: { color: "var(--live)", label: "Live" },
  fail: { color: "var(--critical)", label: "Missing" },
};

const stateText = { done: "Done", current: "Current", next: "Not yet", blocked: "Blocked" } as const;

// Horizontal phase rail: as-is status of this trip. Spec: product doc §5.14.
export default function PhaseRail() {
  const { nodes, gate, decl } = useTrip();
  const [hasFlight, setHasFlight] = useState(true);
  const [passMissing, setPassMissing] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);

  // The rail reads its live values from the Journey Timeline store.
  const unreviewed = (Object.keys(decl.review) as (keyof typeof decl.review)[]).find((k) => decl.review[k] === "unreviewed");
  const phases: Phase[] = useMemo(() => {
    const base = hasFlight ? flightPhases : railPhases;
    return base.map((p): Phase => {
      if (p.id === "pack" && unreviewed) {
        const name = unreviewed[0].toUpperCase() + unreviewed.slice(1);
        return { ...p, state: "blocked", blocker: `${name} section not reviewed`, checks: [{ label: "Declared sections", value: `${name} not reviewed`, state: "fail" }, ...p.checks] };
      }
      if (p.id === "preflight" && hasFlight && passMissing) {
        return { ...p, state: "blocked", blocker: "Boarding pass AZ 610 is not in Wallet", checks: [{ label: "Boarding pass", value: "Not in Wallet", state: "fail" }, ...p.checks] };
      }
      if ((p.id === "preflight" || p.id === "flight") && hasFlight) {
        return {
          ...p,
          summary: p.id === "flight" ? `${gate} · risk 34% · pickup ${landingToPickupMin}m` : `Gate ${gate} · 14:05`,
          checks: p.checks.map((c) => (c.label === "Live gate" ? { ...c, value: gate } : c.label === "Gate window" ? { ...c, value: `${gate} · 14:05–14:20` } : c)),
        };
      }
      return p;
    });
  }, [hasFlight, passMissing, gate, unreviewed]);
  const nodeCount = (id: string) => nodes.filter((n) => n.phase === id).length;

  const current = phases.find((p) => p.state === "current" || p.state === "blocked") ?? phases[0];
  // The detail panel stays closed unless a phase is picked or the current one is blocked.
  const open = phases.find((p) => p.id === selected) ?? (current.state === "blocked" ? current : null);

  return (
    <section id="phase-rail" aria-label="Trip phases" className="scroll-mt-16 space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="hud-label flex items-center gap-3 text-label-2">
          <span className="text-live">{"//"}</span><span className="text-label-3">02</span> Phases
        </h2>
        <span className="h-px flex-1 bg-separator" aria-hidden />
        <label className="hud-label flex items-center gap-1.5 text-label-3">
          <input type="checkbox" checked={!hasFlight} onChange={(e) => { setHasFlight(!e.target.checked); setSelected(null); }}
            className="accent-[var(--live)]" />
          Preview a trip with no flight
        </label>
      </div>

      <ol className="glass flex overflow-x-auto p-0">
        {phases.map((p, i) => {
          const isOpen = open?.id === p.id;
          const color = p.state === "blocked" ? "var(--critical)" : p.state === "current" ? "var(--live)" : p.state === "done" ? "var(--label-2)" : "var(--label-3)";
          return (
            <li key={p.id} className="min-w-[7.5rem] flex-1">
              <button onClick={() => { haptic("selection"); setSelected(isOpen ? "" : p.id); }} aria-pressed={isOpen}
                aria-label={`${p.name}: ${stateText[p.state]}${p.blocker ? `, ${p.blocker}` : ""}`}
                className={`relative w-full px-3 pb-3 pt-4 text-left transition-colors ${isOpen ? "bg-white/[0.05]" : "hover:bg-white/[0.025]"}`}>
                {/* rail segment */}
                <span aria-hidden className="absolute left-0 right-0 top-[25px] h-px"
                  style={{ background: p.state === "done" ? "var(--label-2)" : "var(--separator)", left: i === 0 ? "1.25rem" : 0 }} />
                <span aria-hidden className="relative grid size-5 place-items-center border bg-black" style={{ borderColor: color }}>
                  {p.state === "done" && <Check size={11} style={{ color }} />}
                  {p.state === "current" && <span className="size-2 bg-live motion-safe:animate-pulse" />}
                  {p.state === "blocked" && <span className="text-[11px] font-bold" style={{ color }}>!</span>}
                </span>
                <p className="mt-2 flex items-center gap-1.5">
                  <span className="num text-[10px] text-label-3">{String(i + 1).padStart(2, "0")}</span>
                  <span className="whitespace-nowrap font-display text-sm font-semibold uppercase tracking-[0.06em]" style={{ color: p.state === "next" ? "var(--label-2)" : undefined }}>{p.name}</span>
                </p>
                <p className="hud-label mt-0.5" style={{ color }}>{stateText[p.state]}</p>
                {p.state === "blocked" ? (
                  <p className="mt-1 text-xs leading-snug text-critical">{p.blocker}</p>
                ) : (
                  <p className={`mt-1 flex items-center gap-1 font-mono text-[10px] uppercase leading-snug ${p.live ? "text-live" : "text-label-3"}`}>
                    {p.live && <Radio size={10} className="shrink-0 motion-safe:animate-pulse" aria-hidden />}
                    {p.summary}
                  </p>
                )}
                {p.id === "flight" && flightGapAlert && (
                  <p className="mt-1 font-mono text-[10px] uppercase leading-snug text-critical">Gap · {flightGapAlert}</p>
                )}
                {isOpen && <span aria-hidden className="absolute inset-x-0 bottom-0 h-0.5" style={{ background: color }} />}
              </button>
            </li>
          );
        })}
      </ol>

      {open && <div className={`glass p-4 ${open.state === "blocked" ? "border-critical/50!" : open.state === "current" ? "live" : ""}`}
        style={open.state === "blocked" ? { ["--b" as string]: "var(--critical)" } : undefined}>
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <p className="font-display text-xl font-semibold uppercase tracking-[0.08em]">{open.name}</p>
          <StatusPill
            status={open.state === "blocked" ? "critical" : open.state === "current" ? "info" : open.state === "done" ? "onTime" : "watch"}
            text={stateText[open.state]} />
          {open.id === "preflight" && (
            <button onClick={() => { haptic(passMissing ? "success" : "warning"); setPassMissing((v) => !v); }}
              className="hud-label ml-auto border border-line px-2.5 py-1 text-label-3 hover:text-label">
              {passMissing ? "Restore pass" : "Simulate missing pass"}
            </button>
          )}
          {open.id === "close" && (
            <Link href="/trips/archive" className="hud-label border border-live/50 px-2.5 py-1 text-live">Open archive</Link>
          )}
          {open.id === "pack" && (
            <Link href="/trips/pack" className="hud-label border border-live/50 px-2.5 py-1 text-live">Open pack inventory</Link>
          )}
          <Link href={`/trips/journey#phase=${open.id}`} className={`hud-label border border-line px-2.5 py-1 text-label-2 hover:text-live ${open.id === "preflight" ? "" : "ml-auto"}`}>
            {nodeCount(open.id)} nodes on timeline →
          </Link>
        </div>

        {open.state === "blocked" ? (
          <div className="flex flex-wrap items-center gap-3 border border-critical/40 bg-critical/5 p-3">
            <AlertOctagon size={18} className="text-critical" aria-hidden />
            <p className="flex-1 font-semibold">{open.blocker}</p>
            {open.id === "pack" ? (
              <Link href="/trips/pack" className="hud-label inline-flex items-center gap-1.5 bg-live px-3 py-2 font-bold text-black">Review in Pack inventory</Link>
            ) : (
              <button onClick={() => { haptic("success"); setPassMissing(false); }}
                className="hud-label inline-flex items-center gap-1.5 bg-live px-3 py-2 font-bold text-black">
                <WalletCards size={12} aria-hidden /> Add to Wallet
              </button>
            )}
          </div>
        ) : (
          <dl className="grid grid-cols-1 gap-px bg-separator sm:grid-cols-2 lg:grid-cols-3">
            {open.checks.map((c) => (
              <div key={c.label} className="flex items-center gap-3 bg-black px-3 py-2.5">
                {c.state === "ok" ? <Check size={14} style={{ color: checkStyle.ok.color }} aria-hidden />
                  : c.state === "live" ? <Radio size={14} className="motion-safe:animate-pulse" style={{ color: checkStyle.live.color }} aria-hidden />
                  : <Circle size={12} style={{ color: checkStyle[c.state].color }} aria-hidden />}
                <div className="min-w-0 flex-1">
                  <dt className="hud-label text-label-3">{c.label}</dt>
                  <dd className="truncate font-mono text-xs uppercase" style={{ color: c.state === "live" ? "var(--live)" : undefined }}>{c.value}</dd>
                </div>
                <span className="sr-only">{checkStyle[c.state].label}</span>
              </div>
            ))}
          </dl>
        )}
      </div>}
    </section>
  );
}
