"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusPill, statusMeta } from "@/components/ui";
import type { Status } from "@/lib/data";
import { useBusiness } from "@/lib/businessStore";
import { formatKpi, kpiOf, readKpi, targetText, type KpiCtx, type KpiDef, type Point, type Source } from "@/lib/kpis";
import { useTrip } from "@/lib/store";

// Shared KPI pieces (dashboard, function workspace, process sheet). Charts are single-series in `--live`, the target
// is a dashed line, status is always icon + label. Every computed coordinate is rounded (server and browser agree).

const f = (n: number) => Math.round(n * 10) / 10;
export const kpiStatusText: Partial<Record<Status, string>> = { onTime: "On target", watch: "Near", critical: "Off target", info: "No data" };

export function useKpiCtx(): KpiCtx {
  const { plan, contracts, assets, log, ops } = useBusiness();
  const { business } = useTrip();
  return { plan, contracts, assets, log, ops, business };
}

export function KpiStatus({ status }: { status: Status }) {
  return <StatusPill status={status} text={kpiStatusText[status]} />;
}

export function SourceTag({ source }: { source: Source }) {
  return source === "live"
    ? <span className="hud-label border border-live/50 px-1 text-[9px]! text-live" title="Computed from PFLAY's records">Live</span>
    : <span className="hud-label border border-line px-1 text-[9px]! text-label-3" title="Sample series until a source is connected">Sample</span>;
}

const bounds = (values: number[], target: number) => {
  const lo = Math.min(...values, target), hi = Math.max(...values, target);
  const pad = (hi - lo || Math.abs(hi) || 1) * 0.12;
  return [lo - pad, hi + pad] as const;
};

// A small trend line with the target dashed behind it.
export function Sparkline({ series, target, w = 88, h = 22, label }: { series: Point[] | null; target: number; w?: number; h?: number; label: string }) {
  if (!series?.length) return <span className="hud-label inline-block text-center text-label-3" style={{ width: w }} title="Live from the current records; history builds as the journal grows">live</span>;
  const v = series.map((p) => p.value);
  const [lo, hi] = bounds(v, target);
  const x = (i: number) => f((i / Math.max(1, v.length - 1)) * (w - 4) + 2);
  const y = (n: number) => f(h - 2 - ((n - lo) / (hi - lo)) * (h - 4));
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${label}: trend over ${series.length} points`} className="shrink-0">
      <line x1={0} x2={w} y1={y(target)} y2={y(target)} stroke="var(--label-3)" strokeDasharray="2 2" strokeWidth={1} />
      <polyline points={v.map((n, i) => `${x(i)},${y(n)}`).join(" ")} fill="none" stroke="var(--live)" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(v.length - 1)} cy={y(v[v.length - 1])} r={2} fill="var(--live)" />
    </svg>
  );
}

// The detail chart: the year's trend with axis labels, the target line and a hover crosshair with the value.
export function TrendChart({ def, series, target }: { def: KpiDef; series: Point[]; target: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 180, L = 52, R = 12, T = 12, B = 26;
  const v = series.map((p) => p.value);
  const [lo, hi] = bounds(v, target);
  const x = (i: number) => f(L + (i / Math.max(1, v.length - 1)) * (W - L - R));
  const y = (n: number) => f(T + (1 - (n - lo) / (hi - lo)) * (H - T - B));
  const ticks = [lo + (hi - lo) * 0.1, (lo + hi) / 2, hi - (hi - lo) * 0.1];
  const pick = (e: React.PointerEvent<SVGRectElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    setHover(Math.max(0, Math.min(v.length - 1, Math.round(((px - L) / (W - L - R)) * (v.length - 1)))));
  };
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" role="img" aria-label={`${def.name} over ${series.length} periods, target ${formatKpi(def, target)}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--separator)" />
            <text x={L - 6} y={y(t) + 3} textAnchor="end" fontSize="9" fontFamily="var(--font-mono)" fill="var(--label-3)">{formatKpi(def, t, true)}</text>
          </g>
        ))}
        <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="var(--label-2)" strokeDasharray="4 3" />
        <text x={W - R} y={y(target) - 4} textAnchor="end" fontSize="9" fontFamily="var(--font-mono)" fill="var(--label-2)">target {formatKpi(def, target)}</text>
        {series.map((p, i) => (i % Math.ceil(series.length / 6) === 0 || i === series.length - 1) && (
          <text key={p.label + i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="9" fontFamily="var(--font-mono)" fill="var(--label-3)">{p.label}</text>
        ))}
        <polyline points={v.map((n, i) => `${x(i)},${y(n)}`).join(" ")} fill="none" stroke="var(--live)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={H - B} stroke="var(--label-3)" />
            <circle cx={x(hover)} cy={y(v[hover])} r={4} fill="var(--live)" stroke="var(--bg)" strokeWidth={2} />
          </g>
        )}
        <rect x={L} y={T} width={W - L - R} height={H - T - B} fill="transparent" onPointerMove={pick} onPointerLeave={() => setHover(null)} />
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-0 border border-line bg-black/95 px-2 py-1 font-mono text-[11px]"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${x(hover) > W / 2 ? "-105%" : "5%"})` }}>
          <span className="text-label-3">{series[hover].label} · </span><span className="text-label">{formatKpi(def, v[hover])}</span>
        </div>
      )}
    </div>
  );
}

// Value at each branch: horizontal bars on one scale with a tick at each branch's target.
export function BranchBars({ def, rows }: { def: KpiDef; rows: { id: string; city: string; value: number | null; target: number; status: Status }[] }) {
  const max = Math.max(...rows.map((r) => Math.max(r.value ?? 0, r.target)), 1e-9);
  return (
    <ul className="space-y-1.5" aria-label={`${def.name} by branch`}>
      {rows.map((r) => (
        <li key={r.id} className="grid grid-cols-[6.5rem_1fr_4.5rem] items-center gap-2 text-sm" title={`${r.city}: ${formatKpi(def, r.value)} · target ${formatKpi(def, r.target)}`}>
          <span className="truncate">{r.city}</span>
          <span className="relative h-3 bg-inset">
            {r.value !== null && <span className="absolute inset-y-0 left-0 rounded-r-[2px] bg-live/70" style={{ width: `${Math.max(1, (r.value / max) * 100)}%` }} />}
            <span className="absolute inset-y-[-3px] w-px bg-label-2" style={{ left: `${(r.target / max) * 100}%` }} aria-hidden />
          </span>
          <span className="num flex items-center justify-end gap-1 text-xs">
            {(() => { const { Icon, color } = statusMeta[r.status]; return <Icon size={11} style={{ color }} aria-label={kpiStatusText[r.status]} />; })()}
            {formatKpi(def, r.value)}
          </span>
        </li>
      ))}
    </ul>
  );
}

// A compact list of named KPIs with value, target, trend and status, for the group or one branch. Each row opens the
// KPI on the dashboard.
export function KpiList({ names, branch = null, label }: { names: string[]; branch?: string | null; label: string }) {
  const ctx = useKpiCtx();
  const rows = names.map((n) => kpiOf(n)).filter((d): d is KpiDef => !!d)
    .map((def) => ({ def, r: readKpi(def, ctx, def.group ? null : branch)! }));
  return (
    <ul aria-label={label} className="glass divide-y divide-separator">
      {rows.map(({ def, r }) => (
        <li key={def.key}>
          <Link href={`/business/kpis#kpi=${def.slug}`} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-3 py-2 hover:bg-white/[0.03] sm:grid-cols-[1fr_6rem_auto_auto_auto]">
            <span className="min-w-0"><span className="block truncate text-sm">{def.name}</span>
              <span className="hud-label block text-label-3">target {targetText(def, def.group ? null : branch)}</span></span>
            <span className="num text-right text-sm">{formatKpi(def, r.value)}</span>
            <span className="hidden sm:block"><Sparkline series={r.series} target={r.target} w={72} label={def.name} /></span>
            <span className="hidden sm:block"><KpiStatus status={r.status} /></span>
            <span className="hidden sm:block"><SourceTag source={r.source} /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
