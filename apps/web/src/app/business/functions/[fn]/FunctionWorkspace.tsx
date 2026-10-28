"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { StatusPill, statusMeta } from "@/components/ui";
import { companyBranches } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { cadenceLabel, functionOf, operationOf, operations, procGlyph, procStatus, processes, runInfo, stateAt } from "@/lib/matrix";
import { haptic } from "@/lib/haptics";
import { KpiList, kpiStatusText, useKpiCtx } from "@/components/kpi";
import { formatKpi, kpiOf, readKpi } from "@/lib/kpis";
import { BranchSelect } from "../../parts";

// One function's workspace: the processes it runs, by operation, and its KPIs with values — the function's headline
// KPIs first, then each process's KPIs and the operations it works in. Tab in the hash (#tab=kpis).
const tabs = ["Processes", "KPIs"] as const;
type Tab = (typeof tabs)[number];

export default function FunctionWorkspace({ fn, steps }: { fn: string; steps: Record<string, number> }) {
  const [tab, setTab] = useState<Tab>("Processes");
  useEffect(() => {
    const t = setTimeout(() => {
      const m = window.location.hash.match(/tab=(\w+)/);
      const hit = tabs.find((x) => x.toLowerCase() === m?.[1]);
      if (hit) setTab(hit);
    }, 0);
    return () => clearTimeout(t);
  }, []);
  const pick = (t: Tab) => { haptic("selection"); setTab(t); history.replaceState(null, "", `#tab=${t.toLowerCase()}`); };
  const procs = processes.filter((p) => p.fn === fn);
  const count: Record<Tab, number> = { Processes: procs.length, KPIs: procs.reduce((s, p) => s + p.kpis.length, 0) };

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Function" className="flex flex-wrap border border-line p-0.5">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => pick(t)} className={`hud-label px-2.5 py-1.5 ${tab === t ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>
            {t} <span className="num text-label-3">{count[t]}</span>
          </button>
        ))}
      </div>
      {tab === "Processes" && <ProcessList fn={fn} steps={steps} />}
      {tab === "KPIs" && <FunctionKpis fn={fn} />}
    </div>
  );
}

// The function's KPIs with values: headline KPIs first, then each process's KPIs, then the operations it works in. For
// the group or one branch; every KPI opens on the dashboard. Live where PFLAY holds the data, else labelled sample.
function FunctionKpis({ fn }: { fn: string }) {
  const ctx = useKpiCtx();
  const [branch, setBranch] = useState("all");
  const b = branch === "all" ? null : branch;
  const procs = processes.filter((p) => p.fn === fn);
  const opsHere = operations.filter((o) => procs.some((p) => p.op === o.id));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="hud-label text-label-3">Values for {b ? companyBranches.find((x) => x.id === b)!.city : "the group"} · <Link href={`/business/kpis`} className="text-live hover:underline">KPI dashboard</Link></p>
        <div className="w-56"><BranchSelect value={branch} onChange={setBranch} all /></div>
      </div>
      <p className="hud-label text-label-2">Function KPIs · headline</p>
      <KpiList names={functionOf(fn).kpis} branch={b} label={`${functionOf(fn).name} headline KPIs`} />
      <p className="hud-label text-label-2">Process KPIs</p>
      <ul className="glass divide-y divide-separator">
        {procs.map((p) => (
          <li key={p.id} className="grid grid-cols-1 gap-1.5 px-3 py-2 md:grid-cols-[5.5rem_14rem_1fr]">
            <Link href={`/business/processes/${p.id}`} className="num text-[11px] text-label-3 hover:text-live">{p.code}</Link>
            <span className="font-semibold">{p.metric}</span>
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              {p.kpis.map((k) => kpiOf(k)!).map((d) => {
                const r = readKpi(d, ctx, d.group ? null : b)!, { Icon, color } = statusMeta[r.status];
                return (
                  <Link key={d.key} href={`/business/kpis#kpi=${d.slug}`} className="flex items-center gap-1.5 text-xs hover:text-live">
                    <Icon size={11} style={{ color }} aria-label={kpiStatusText[r.status]} />
                    <span className="text-label-2">{d.name}</span><span className="num text-label">{formatKpi(d, r.value)}</span>
                    {r.source === "sample" && <span className="hud-label text-[9px]! text-label-3">sample</span>}
                  </Link>
                );
              })}
            </span>
          </li>
        ))}
      </ul>
      <p className="hud-label text-label-2">Operations this function works in</p>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {opsHere.map((o) => (
          <div key={o.id} className="space-y-1.5">
            <p className="hud-label text-label-3">{o.code} · {o.name} · {o.scope}</p>
            <KpiList names={o.kpis} branch={b} label={`${o.name} KPIs`} />
          </div>
        ))}
      </div>
    </div>
  );
}

// Processes of the function, by operation, with their state at every branch.
function ProcessList({ fn, steps }: { fn: string; steps: Record<string, number> }) {
  const { ops } = useBusiness();
  return (
    <div className="space-y-4">
      {operations.filter((o) => processes.some((p) => p.fn === fn && p.op === o.id)).map((o) => (
        <section key={o.id} className="space-y-1.5">
          <p className="hud-label text-label-2">{o.code} · {operationOf(o.id).name} <span className="text-label-3">· {o.scope}</span></p>
          <ul className="glass divide-y divide-separator">
            {processes.filter((p) => p.fn === fn && p.op === o.id).map((p) => {
              const late = companyBranches.filter((b) => runInfo(b.id, p, ops).overdue).length;
              return (
                <li key={p.id}>
                  <Link href={`/business/processes/${p.id}`} className="grid grid-cols-1 gap-2 px-3 py-2 hover:bg-white/[0.03] md:grid-cols-[5.5rem_1fr_auto] md:items-center">
                    <span className="num text-[11px] text-label-3">{p.code}</span>
                    <span className="min-w-0"><span className="block font-semibold">{p.title}</span>
                      <span className="hud-label block text-label-3">{cadenceLabel[p.cadence]} · {steps[p.id]} steps · {p.metric}{p.central ? " · run by HQ" : ""}</span></span>
                    <span className="flex items-center gap-1" aria-label="State by branch">
                      {companyBranches.map((b) => {
                        const s = stateAt(b.id, p.id, ops), st = procStatus[s];
                        return <span key={b.id} title={`${b.city}: ${s}`} className="num w-7 text-center text-[10px]" style={{ color: st ? statusMeta[st].color : "var(--label-3)" }}>{procGlyph[s]}<span className="block text-label-3">{b.iata}</span></span>;
                      })}
                      {late > 0 && <StatusPill status="delayed" text={`${late} late`} />}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
