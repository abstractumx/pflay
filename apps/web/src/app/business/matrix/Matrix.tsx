"use client";

import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { SectionLabel, SegmentMeter, StatusPill, statusMeta } from "@/components/ui";
import { branchOf, companyBranches } from "@/lib/business";
import { useBusiness } from "@/lib/businessStore";
import { haptic } from "@/lib/haptics";
import {
  cadenceLabel, cellProcesses, coverage, coverageStatus, functionOf, functions, operationOf, operations, ownerAt, processOf, processes, procGlyph, procStates,
  procStatus, runInfo, stateAt, tiers, type OpsView, type ProcState, type Process,
} from "@/lib/matrix";
import { shortDate } from "@/lib/business";
import { Kpi } from "../parts";

// Operating matrix: rows = functions, columns = operations (internal | external), cells = processes, for one branch.
// Changing a process state writes to the Business Journey. Deep link #branch=<id>&proc=<process id>. Spec: §5.17.

type View = "processes" | "coverage";
interface Sel { fn?: string; op?: string; proc?: string }

const stateColor = (s: ProcState) => (procStatus[s] ? statusMeta[procStatus[s]!].color : "var(--label-3)");
const pct = (n: number) => `${Math.round(n * 100)}%`;

function readHash() {
  const get = (k: string) => window.location.hash.match(new RegExp(`${k}=([^&]+)`))?.[1];
  return { branch: get("branch"), proc: get("proc") };
}

export default function Matrix() {
  const { ops: ov, setProcState } = useBusiness();
  const [branch, setBranchState] = useState("nyc");
  const [sel, setSelState] = useState<Sel>({});
  const [view, setView] = useState<View>("processes");

  // Deep link in, once the hash is readable (client only).
  useEffect(() => {
    const read = () => {
      const h = readHash();
      if (h.branch && companyBranches.some((b) => b.id === h.branch)) setBranchState(h.branch);
      if (h.proc && processes.some((p) => p.id === h.proc)) {
        const p = processOf(h.proc);
        setSelState({ fn: p.fn, op: p.op, proc: p.id });
        setTimeout(() => document.getElementById(`proc-${p.id}`)?.scrollIntoView({ block: "center" }), 50);
      }
    };
    const t = setTimeout(read, 0);
    window.addEventListener("hashchange", read);
    return () => { clearTimeout(t); window.removeEventListener("hashchange", read); };
  }, []);

  const writeHash = (b: string, proc?: string) => history.replaceState(null, "", `#branch=${b}${proc ? `&proc=${proc}` : ""}`);
  const setBranch = (b: string) => { haptic("selection"); setBranchState(b); writeHash(b, sel.proc); };
  const select = (s: Sel) => { haptic("selection"); setSelState(s); writeHash(branch, s.proc); };

  const b = branchOf(branch);
  const all = coverage(branch, processes, ov);

  return (
    <div className="space-y-6">
      {/* Branch strip */}
      <div role="radiogroup" aria-label="Branch" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-7">
        {companyBranches.map((x) => {
          const c = coverage(x.id, processes, ov);
          const on = x.id === branch;
          return (
            <button key={x.id} role="radio" aria-checked={on} onClick={() => setBranch(x.id)}
              className={`glass space-y-1.5 p-2.5 text-left ${on ? "bg-live/10" : "hover:bg-white/[0.03]"}`} style={on ? { ["--b" as string]: "var(--live)" } : undefined}>
              <span className="flex items-center justify-between gap-2">
                <span className="font-semibold">{x.city}</span>
                <span className="num text-[11px] text-label-3">{x.iata}</span>
              </span>
              <SegmentMeter value={c.score} segments={12} color={statusMeta[coverageStatus(c)].color} label={`${x.city} process coverage`} />
              <span className="hud-label flex justify-between text-label-3">
                <span>{pct(c.score)}</span>
                <span className={c.gap ? "text-critical" : ""}>{c.gap} gap{c.gap === 1 ? "" : "s"}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Kpi label={`${b.city} coverage`} value={pct(all.score)} sub={`${all.applicable} processes apply · ${b.status}`} tone={statusMeta[coverageStatus(all)].color} />
        <Kpi label="Running locally" value={`${all.running}`} sub={`head · ${b.head}`} />
        <Kpi label="Run by HQ" value={`${all.hq}`} sub="central · Milan" />
        <Kpi label="Partial" value={`${all.partial}`} sub="not yet to the SOP" tone={all.partial ? "var(--watch)" : undefined} />
        <Kpi label="Gaps" value={`${all.gap}`} sub={`${all.na} not applicable`} tone={all.gap ? "var(--critical)" : undefined} />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div role="radiogroup" aria-label="Cell view" className="flex border border-line p-0.5">
          {(["processes", "coverage"] as const).map((v) => (
            <button key={v} role="radio" aria-checked={view === v} onClick={() => { haptic("selection"); setView(v); }}
              className={`hud-label px-2.5 py-1.5 ${view === v ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>{v}</button>
          ))}
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Legend">
          {procStates.map((s) => <li key={s} className="hud-label" style={{ color: stateColor(s) }}>{procGlyph[s]} {s}</li>)}
          <li className="hud-label text-delayed">! Overdue run</li>
        </ul>
        {(sel.fn || sel.op) && <button onClick={() => select({})} className="hud-label ml-auto text-live">Clear selection</button>}
      </div>

      <section className="space-y-2">
        <SectionLabel code="01">{b.city} · function × operation</SectionLabel>
        <div className="glass overflow-x-auto">
          <table className="w-full min-w-[960px] table-fixed border-collapse text-left">
            <thead>
              <tr className="hud-label text-label-3">
                <th className="w-48 px-3 pt-2" />
                {(["Internal", "External"] as const).map((s) => (
                  <th key={s} colSpan={operations.filter((o) => o.scope === s).length} className="border-l border-separator px-3 pt-2 font-normal">
                    {s} operations
                  </th>
                ))}
              </tr>
              <tr className="border-b border-line">
                <th className="hud-label px-3 py-2 font-normal text-label-3">Function ↓ · operation →</th>
                {operations.map((o, i) => {
                  const c = coverage(branch, processes.filter((p) => p.op === o.id), ov);
                  const on = sel.op === o.id && !sel.fn;
                  return (
                    <th key={o.id} className={`px-2 py-2 align-bottom font-normal ${i === 4 ? "border-l border-separator" : ""}`}>
                      <button onClick={() => select({ op: o.id })} aria-pressed={on} className={`w-full text-left ${on ? "text-live" : "hover:text-live"}`}>
                        <span className="num block text-[10.5px] text-label-3">{o.code} · {pct(c.score)}</span>
                        <span className="block text-sm font-semibold leading-tight">{o.name}</span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {tiers.map((t) => (
                <Fragment key={t}>
                  <tr><td colSpan={operations.length + 1} className="hud-label bg-inset px-3 py-1 text-label-3">{t} functions</td></tr>
                  {functions.filter((f) => f.tier === t).map((f) => {
                    const fc = coverage(branch, processes.filter((p) => p.fn === f.id), ov);
                    const rowOn = sel.fn === f.id && !sel.op;
                    return (
                      <tr key={f.id} className="border-b border-separator">
                        <th scope="row" className="px-3 py-2 align-top font-normal">
                          <button onClick={() => select({ fn: f.id })} aria-pressed={rowOn} className={`w-full text-left ${rowOn ? "text-live" : "hover:text-live"}`}>
                            <span className="block text-sm font-semibold">{f.name}</span>
                            <span className="num block text-[10.5px] text-label-3">{f.code} · {pct(fc.score)}{fc.gap ? <span className="text-critical"> · {fc.gap} gap</span> : null}</span>
                          </button>
                        </th>
                        {operations.map((o, i) => (
                          <Cell key={o.id} list={cellProcesses(f.id, o.id)} branch={branch} ov={ov} view={view} sel={sel} border={i === 4}
                            onCell={() => select({ fn: f.id, op: o.id })} onProc={(p) => select({ fn: p.fn, op: p.op, proc: p.id })} />
                        ))}
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
        <p className="font-mono text-[10.5px] uppercase text-label-3">
          Coverage = running locally or from HQ, partial counts half · built from the Function × Operations × Process templates · sample data
        </p>
      </section>

      <Detail branch={branch} sel={sel} ov={ov} onState={(p, s) => { haptic(s === "Gap" ? "warning" : "success"); setProcState(branch, p, s); }}
        onProc={(p) => select({ fn: p.fn, op: p.op, proc: p.id })} onBranch={setBranch} />
    </div>
  );
}

function Cell({ list, branch, ov, view, sel, border, onCell, onProc }: {
  list: Process[]; branch: string; ov: OpsView; view: View; sel: Sel; border: boolean;
  onCell: () => void; onProc: (p: Process) => void;
}) {
  const on = list.length > 0 && sel.fn === list[0].fn && sel.op === list[0].op;
  const cls = `px-2 py-2 align-top ${border ? "border-l border-separator" : ""} ${on ? "bg-live/10" : ""}`;
  if (!list.length) return <td className={`${cls} text-label-3`} aria-label="No process">—</td>;
  if (view === "coverage") {
    const c = coverage(branch, list, ov);
    const color = c.applicable ? statusMeta[coverageStatus(c)].color : "var(--label-3)";
    return (
      <td className={cls}>
        <button onClick={onCell} className="block w-full space-y-1 text-left" aria-label={`${c.running + c.hq} of ${c.applicable} running, ${c.gap} gaps`}>
          <span className="num block text-sm" style={{ color }}>{c.applicable ? `${c.running + c.hq}/${c.applicable}` : "N/A"}</span>
          <span className="block h-1 bg-separator"><span className="block h-1" style={{ width: pct(c.score), background: color }} /></span>
          {(c.gap > 0 || c.partial > 0) && <span className="hud-label block text-label-3">{c.gap ? `${c.gap} gap ` : ""}{c.partial ? `${c.partial} partial` : ""}</span>}
        </button>
      </td>
    );
  }
  return (
    <td className={cls}>
      <ul className="flex flex-wrap gap-1">
        {list.map((p) => {
          const s = stateAt(branch, p.id, ov);
          const c = stateColor(s);
          const late = runInfo(branch, p, ov).overdue;
          return (
            <li key={p.id}>
              <button onClick={() => onProc(p)} title={`${p.title} · ${s}${late ? " · overdue" : ""}`} aria-label={`${p.code} ${p.title}: ${s}${late ? ", overdue" : ""}`} aria-pressed={sel.proc === p.id}
                className="num inline-flex items-center gap-1 border px-1 py-0.5 text-[10.5px]"
                style={{ color: c, borderColor: sel.proc === p.id ? "var(--live)" : `color-mix(in srgb, ${c} 40%, transparent)`, background: `color-mix(in srgb, ${c} 8%, transparent)` }}>
                <span aria-hidden>{procGlyph[s]}</span>{p.code}{late && <span aria-hidden className="text-delayed">!</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </td>
  );
}

function RunNote({ branch, p, ov }: { branch: string; p: Process; ov: OpsView }) {
  const r = runInfo(branch, p, ov);
  if (!r.last && !r.due) return <span className="hud-label ml-2 text-label-3">{cadenceLabel[p.cadence]}</span>;
  return (
    <span className={`hud-label ml-2 ${r.overdue ? "text-delayed" : "text-label-3"}`}>
      {cadenceLabel[p.cadence]}{r.last ? ` · last run ${shortDate(r.last)}` : ""}{r.due ? ` · ${r.overdue ? `overdue ${r.daysLate} d` : `due ${shortDate(r.due)}`}` : ""}
    </span>
  );
}

function StatePill({ s }: { s: ProcState }) {
  const st = procStatus[s];
  return st ? <StatusPill status={st} text={s} /> : <span className="hud-label border border-line px-1.5 py-0.5 text-label-3">{procGlyph[s]} N/A</span>;
}

function Detail({ branch, sel, ov, onState, onProc, onBranch }: {
  branch: string; sel: Sel; ov: OpsView; onState: (proc: string, s: ProcState) => void; onProc: (p: Process) => void; onBranch: (b: string) => void;
}) {
  const city = branchOf(branch).city;
  const list = processes.filter((p) => (!sel.fn || p.fn === sel.fn) && (!sel.op || p.op === sel.op));
  // Nothing selected: what needs work at this branch.
  const open = !sel.fn && !sel.op;
  const shown = open ? list.filter((p) => ["Gap", "Partial"].includes(stateAt(branch, p.id, ov))).sort((a, b) => stateAt(branch, a.id, ov).localeCompare(stateAt(branch, b.id, ov))) : list;
  const title = open ? `${city} · to fix` : [sel.fn && functionOf(sel.fn).name, sel.op && operationOf(sel.op).name].filter(Boolean).join(" × ") + ` · ${city}`;
  const op = sel.op ? operationOf(sel.op) : null;

  return (
    <section className="space-y-2" aria-label="Processes">
      <SectionLabel code="02">{title} · {shown.length}</SectionLabel>
      {op && <p className="font-mono text-[11px] uppercase text-label-3">{op.scope} operation · KPIs: {op.kpis.map((k) => k.replace(/^KPI-\d+ /, "")).join(" · ")} · <Link href="/business/kpis" className="text-live hover:underline">values on the KPI dashboard</Link></p>}
      {sel.fn && !sel.op && <p className="font-mono text-[11px] uppercase text-label-3">{functionOf(sel.fn).tier} function · {functionOf(sel.fn).does}</p>}
      <ul className="glass divide-y divide-separator">
        {shown.length === 0 && <li className="px-3 py-3 text-sm text-label-3">{open ? "No gaps or partial processes here." : "No process in this cell."}</li>}
        {shown.map((p) => {
          const s = stateAt(branch, p.id, ov);
          const expanded = sel.proc === p.id;
          return (
            <li key={p.id} id={`proc-${p.id}`} className={`scroll-mt-24 space-y-2 px-3 py-2.5 ${expanded ? "bg-live/10" : ""}`}>
              <div className="flex flex-wrap items-center gap-3">
                <span className="num w-16 text-[11px] text-label-3">{p.code}</span>
                <button onClick={() => onProc(p)} className="min-w-0 flex-1 text-left">
                  <span className="block font-semibold hover:text-live">{p.title}</span>
                  <span className="hud-label block text-label-3">
                    {functionOf(p.fn).name} × {operationOf(p.op).name} · owner {ownerAt(branch, p, s, ov)} · {p.metric} · {p.cadence}
                  </span>
                </button>
                <StatePill s={s} />
              </div>
              <div className="flex flex-wrap items-center gap-1 pl-0 sm:pl-[76px]">
                {procStates.map((x) => (
                  <button key={x} onClick={() => onState(p.id, x)} aria-pressed={s === x}
                    className={`hud-label border px-2 py-0.5 ${s === x ? "" : "border-line text-label-2 hover:text-label"}`}
                    style={s === x ? { color: stateColor(x), borderColor: stateColor(x) } : undefined}>{procGlyph[x]} {x}</button>
                ))}
                <Link href={`/business/processes/${p.id}#branch=${branch}`} className="hud-label ml-2 text-live">Open process →</Link>
                <RunNote branch={branch} p={p} ov={ov} />
              </div>
              {expanded && (
                <div className="space-y-1 sm:pl-[76px]">
                  <p className="hud-label text-label-3">Across branches</p>
                  <ul className="flex flex-wrap gap-1.5">
                    {companyBranches.map((x) => {
                      const xs = stateAt(x.id, p.id, ov);
                      return (
                        <li key={x.id}>
                          <button onClick={() => onBranch(x.id)} aria-pressed={x.id === branch} aria-label={`${x.city}: ${xs}`}
                            className={`num inline-flex items-center gap-1 border px-1.5 py-0.5 text-[11px] ${x.id === branch ? "border-live" : "border-line"}`}>
                            <span style={{ color: stateColor(xs) }} aria-hidden>{procGlyph[xs]}</span>{x.iata}
                            <span className="text-label-3">{xs}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
