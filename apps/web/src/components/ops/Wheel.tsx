"use client";

import Link from "next/link";
import { SectionLabel, StatusPill } from "@/components/ui";
import { companyBranches, shortDate } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { HQ, monthLabel, overdueAll, processOf } from "@/lib/matrix";
import { stages, wheel } from "@/lib/ops/wheel";
import { companySpendFor, useTrip } from "@/lib/store";
import { haptic } from "@/lib/haptics";

// The operating wheel on the Business overview: seven stages around a loop, each with its live figure; the stage that
// needs attention is lit. Coordinates are rounded so server and browser markup match.
const R = 118, C = 160;
const at = (i: number) => {
  const a = (i / stages.length) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.round(C + R * Math.cos(a)), y: Math.round(C + R * Math.sin(a)) };
};

export default function Wheel() {
  const { plan, log, ops, archivePeriod } = useBusiness();
  const { nodes, business } = useTrip();
  const w = wheel(plan, log, ops, (cc) => companySpendFor(nodes, business, cc));
  const late = overdueAll(ops);
  const open = [...ops.open.values()];

  return (
    <section className="space-y-2" aria-label="Operating wheel">
      <SectionLabel code="00">Operating wheel · plan → schedule → run → record → measure → review → archive</SectionLabel>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
        <div className="glass self-start p-2">
          <svg viewBox="0 0 320 320" className="block h-auto w-full" role="img" aria-label={`Operating wheel; next: ${w.next}`}>
            <circle cx={C} cy={C} r={R} fill="none" stroke="var(--line)" strokeDasharray="4 4" />
            {stages.map((_, i) => {
              const a = at(i), b = at(i + 1);
              const mx = Math.round((a.x + b.x) / 2 + (((a.x + b.x) / 2 - C) * 0.12)), my = Math.round((a.y + b.y) / 2 + (((a.y + b.y) / 2 - C) * 0.12));
              return <path key={`p${i}`} d={`M${a.x} ${a.y}Q${mx} ${my} ${b.x} ${b.y}`} fill="none" stroke="var(--live)" strokeOpacity={0.35} strokeWidth={1.2} markerEnd="url(#arrow)" />;
            })}
            <defs><marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L8 4L0 8z" fill="var(--live)" fillOpacity={0.6} /></marker></defs>
            {w.stages.map((s, i) => {
              const p = at(i), lit = s.stage === w.next;
              return (
                <Link key={s.stage} href={s.href}>
                  <g className="cursor-pointer">
                    <circle cx={p.x} cy={p.y} r={30} fill="#000" stroke={s.alert ? "var(--delayed)" : lit ? "var(--live)" : "var(--line)"} strokeWidth={lit ? 2 : 1} />
                    <text x={p.x} y={p.y - 3} textAnchor="middle" fontSize={15} fill={s.alert ? "var(--delayed)" : "var(--label)"} className="font-mono">{s.value}</text>
                    <text x={p.x} y={p.y + 12} textAnchor="middle" fontSize={8.5} fill="var(--label-2)" className="font-mono uppercase">{s.stage}</text>
                  </g>
                </Link>
              );
            })}
            <text x={C} y={C - 6} textAnchor="middle" fontSize={9} fill="var(--label-3)" className="font-mono uppercase">next</text>
            <text x={C} y={C + 12} textAnchor="middle" fontSize={17} fill="var(--live)" className="font-mono uppercase">{w.next}</text>
          </svg>
        </div>
        <div className="space-y-3">
          <ul className="glass divide-y divide-separator">
            {w.stages.map((s) => (
              <li key={s.stage}>
                <Link href={s.href} className="flex items-center gap-3 px-3 py-2 hover:bg-white/[0.03]">
                  <span className="hud-label w-20 text-label-2">{s.stage}</span>
                  <span className="num w-14 text-right">{s.value}</span>
                  <span className="min-w-0 flex-1 truncate text-xs text-label-3">{s.detail}</span>
                  {s.alert && <StatusPill status="delayed" text="Act" />}
                </Link>
              </li>
            ))}
          </ul>
          {w.archive && (
            <div className="glass flex flex-wrap items-center gap-3 p-3">
              <span className="min-w-0 flex-1 text-xs text-label-2">
                {monthLabel(w.archive.period)} has ended{w.archive.late ? " and is past the 10-day close" : ""}: archiving freezes its {w.archive.runs} runs and {w.archive.deviations} deviations.
              </span>
              <button onClick={() => { haptic("success"); archivePeriod(); }} className="hud-label bg-live px-3 py-1.5 font-bold text-black">Archive {monthLabel(w.archive.period)}</button>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="glass space-y-1 p-3">
              <p className="hud-label text-label-2">Overdue runs · {late.length}</p>
              {late.slice(0, 5).map((x) => (
                <Link key={`${x.b.id}${x.p.id}`} href={`/business/processes/${x.p.id}#branch=${x.b.id}`} className="block truncate text-xs hover:text-live">
                  <span className="num text-delayed">{x.b.iata} +{x.r.daysLate}d</span> · {x.p.code} {x.p.title}
                </Link>
              ))}
              {late.length === 0 && <p className="text-xs text-label-3">Nothing overdue.</p>}
            </div>
            <div className="glass space-y-1 p-3">
              <p className="hud-label text-label-2">Next due · {w.dueSoon.length} in 14 days</p>
              {w.dueSoon.slice(0, 5).map((x) => (
                <Link key={`${x.branchId}${x.procId}`} href={`/business/processes/${x.procId}#branch=${x.branchId}`} className="block truncate text-xs hover:text-live">
                  <span className="num text-label-3">{companyBranches.find((b) => b.id === x.branchId)!.iata} {shortDate(x.due)}</span> · {processOf(x.procId).code} {processOf(x.procId).title}
                </Link>
              ))}
            </div>
          </div>
          <p className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href={`/business/processes/ops-review#branch=${HQ}`} className="hud-label text-live">Run the operations review →</Link>
            <Link href="/business/operations" className="hud-label text-live">Operations journal · {open.length} open →</Link>
            <Link href="/business/matrix" className="hud-label text-live">Operating matrix →</Link>
          </p>
        </div>
      </div>
    </section>
  );
}
