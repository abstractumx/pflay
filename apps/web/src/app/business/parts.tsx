"use client";

import Link from "next/link";
import { Bot } from "lucide-react";
import { useEffect, useState } from "react";
import { branchOf, branchStatus, companyBranches, type CompanyBranch } from "@/lib/business";
import { statusMeta } from "@/components/ui";
import type { BizAgent } from "@/lib/agents";
import { processOf, procGlyph, runInfo, stateAt, type OpsView } from "@/lib/matrix";
import { haptic } from "@/lib/haptics";
import { MAP_H, MAP_W, type CountryPath, type MapPoint } from "@/lib/worldmap";

// Shared pieces of the Business sector (SEC-06).

export const inp = "w-full border border-line bg-black px-2.5 py-2 font-mono text-sm outline-none [color-scheme:dark] focus:border-live";

export function Kpi({ value, label, sub, tone }: { value: string; label: string; sub?: string; tone?: string }) {
  return (
    <div className="glass space-y-1 p-3">
      <p className="hud-label text-label-3">{label}</p>
      <p className="num text-2xl" style={tone ? { color: tone } : undefined}>{value}</p>
      {sub && <p className="font-mono text-[10px] uppercase text-label-3">{sub}</p>}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1">
      <span className="hud-label text-label-3">{label}</span>
      {children}
    </label>
  );
}

export function BranchSelect({ value, onChange, all }: { value: string; onChange: (v: string) => void; all?: boolean }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className={inp}>
      {all && <option value="all">All branches</option>}
      {companyBranches.map((b) => <option key={b.id} value={b.id}>{b.city}</option>)}
    </select>
  );
}

export const cityOf = (id: string) => branchOf(id).city;

// Deep links like #item=k41 or #branch=nyc: the value after `key=`, kept in sync with the hash.
export function useHashParam(key: string) {
  const [value, setValue] = useState<string | null>(null);
  useEffect(() => {
    const read = () => {
      const m = window.location.hash.match(new RegExp(`${key}=([^&]+)`));
      setValue(m ? decodeURIComponent(m[1]) : null);
    };
    const t = setTimeout(read, 0);
    window.addEventListener("hashchange", read);
    return () => { clearTimeout(t); window.removeEventListener("hashchange", read); };
  }, [key]);
  // Scroll the target into view once it is known.
  useEffect(() => {
    if (!value) return;
    const t = setTimeout(() => document.getElementById(`${key}-${value}`)?.scrollIntoView({ block: "center" }), 50);
    return () => clearTimeout(t);
  }, [key, value]);
  return [value, (v: string | null) => { setValue(v); history.replaceState(null, "", v ? `#${key}=${v}` : window.location.pathname); }] as const;
}

// World map of branches: outlines and points are projected on the server (lib/worldmap.ts).
export function BranchMap({ paths, points, selected, onPick, highlight }: {
  paths: CountryPath[]; points: MapPoint[]; selected?: string | null; onPick?: (id: string) => void; highlight?: string | null;
}) {
  const hq = companyBranches[0];
  const at = (id: string) => points.find((p) => p.id === id)!;
  return (
    <svg viewBox={`0 0 ${MAP_W} ${MAP_H}`} className="block h-auto w-full" role="group" aria-label="World map of company branches">
      {paths.map((c) => <path key={c.id} d={c.d} fill="var(--inset)" stroke="var(--line)" strokeWidth={0.5} aria-hidden />)}
      {/* HQ links */}
      {companyBranches.filter((b) => b.id !== hq.id).map((b) => {
        const a = at(hq.id), z = at(b.id);
        const mx = Math.round((a.x + z.x) / 2), my = Math.round(Math.min(a.y, z.y) - Math.abs(a.x - z.x) / 6);
        const lit = highlight === b.id;
        return <path key={b.id} d={`M${a.x} ${a.y}Q${mx} ${my} ${z.x} ${z.y}`} fill="none" aria-hidden
          stroke={lit ? "var(--live)" : "var(--line)"} strokeWidth={lit ? 1.6 : 0.8} strokeDasharray={lit ? undefined : "3 3"} />;
      })}
      {companyBranches.map((b) => <BranchDot key={b.id} b={b} p={at(b.id)} selected={selected === b.id} onPick={onPick} />)}
    </svg>
  );
}

function BranchDot({ b, p, selected, onPick }: { b: CompanyBranch; p: MapPoint; selected: boolean; onPick?: (id: string) => void }) {
  const color = statusMeta[branchStatus[b.status]].color;
  return (
    <g role={onPick ? "button" : undefined} tabIndex={onPick ? 0 : undefined} aria-label={`${b.city}: ${b.status}, ${b.headcount} people`}
      onClick={() => onPick?.(b.id)} onKeyDown={(e) => { if (e.key === "Enter") onPick?.(b.id); }} className={onPick ? "cursor-pointer outline-none" : ""}>
      <circle cx={p.x} cy={p.y} r={selected ? 12 : 8} fill="none" stroke={color} strokeWidth={1} opacity={0.6} />
      <rect x={p.x - 4} y={p.y - 4} width={8} height={8} fill={color} />
      <text x={p.x + 12} y={p.y + 6} fontSize={17} fill={selected ? "var(--live)" : "var(--label-2)"} className="font-mono uppercase">{b.iata}</text>
    </g>
  );
}

// "By branch" or "Register": the two views of the company registers (assets, contracts).
export type RegisterView = "branch" | "register";
export function ViewToggle({ value, onChange }: { value: RegisterView; onChange: (v: RegisterView) => void }) {
  return (
    <div role="radiogroup" aria-label="View" className="flex border border-line p-0.5">
      {([["branch", "By branch"], ["register", "Register"]] as const).map(([k, label]) => (
        <button key={k} role="radio" aria-checked={value === k} onClick={() => { haptic("selection"); onChange(k); }}
          className={`hud-label px-2.5 py-1.5 ${value === k ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>{label}</button>
      ))}
    </div>
  );
}

// Who keeps a register at a branch: the processes that run it there (state, lateness) and the agent of each.
export function Responsible({ branchId, procIds, agents, ops }: { branchId: string; procIds: string[]; agents: BizAgent[]; ops: OpsView }) {
  return (
    <ul className="space-y-1 border-t border-line pt-2">
      {procIds.map((id) => {
        const p = processOf(id), s = stateAt(branchId, id, ops), r = runInfo(branchId, p, ops);
        const agent = agents.find((a) => a.fn === p.fn)?.id;
        return (
          <li key={id}>
            <Link href={`/business/processes/${id}#branch=${branchId}`} className="flex items-center gap-2 text-[12px] hover:text-live">
              <span className="num w-14 shrink-0 text-label-2">{p.code}</span>
              <span className="min-w-0 flex-1 truncate">{p.title}</span>
              <span className="num shrink-0 text-[11px] text-label-3">{procGlyph[s]} {s}</span>
              {r.overdue && <span className="num shrink-0 text-[11px] text-delayed">{r.daysLate} d late</span>}
              {agent && <span className="num hidden shrink-0 items-center gap-1 text-[11px] text-label-3 sm:inline-flex"><Bot className="size-3" aria-hidden />{agent}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
