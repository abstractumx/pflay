"use client";

import Link from "next/link";
import { useState } from "react";
import { X } from "lucide-react";
import { SectionLabel, statusMeta } from "@/components/ui";
import { BranchBars, KpiStatus, SourceTag, Sparkline, TrendChart, kpiStatusText, useKpiCtx } from "@/components/kpi";
import type { Status } from "@/lib/data";
import { companyBranches } from "@/lib/business";
import { functions, operations, processOf } from "@/lib/matrix";
import { formatKpi, kpiBySlug, kpiCatalog, kpiOf, readKpi, targetText, unitLabel, type KpiCtx, type KpiDef, type Reading } from "@/lib/kpis";
import { haptic } from "@/lib/haptics";
import { Kpi, inp, useHashParam } from "../parts";

// KPI dashboard (SEC-06.12): every KPI in the machine with its value, target, trend and status — for the group or one
// branch — as function and operation scorecards, then the full list. Live KPIs are computed from PFLAY's records;
// the rest are labelled sample series until a source is connected. Deep link: #kpi=<slug>.

type Row = { def: KpiDef; r: Reading };
const rank: Record<Status, number> = { critical: 0, delayed: 1, watch: 2, info: 3, onTime: 4 };
const STATUS = ["all", "critical", "watch", "onTime"] as const;

export default function KpiDashboard() {
  const ctx = useKpiCtx();
  const [branch, setBranch] = useState("all");
  const [fn, setFn] = useState("all");
  const [op, setOp] = useState("all");
  const [status, setStatus] = useState<(typeof STATUS)[number]>("all");
  const [source, setSource] = useState("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useHashParam("kpi");
  const b = branch === "all" ? null : branch;

  // A group-only KPI shows its group value in a branch view.
  const read = (d: KpiDef) => readKpi(d, ctx, d.group ? null : b)!;
  const rows: Row[] = kpiCatalog.map((def) => ({ def, r: read(def) }));
  const shown = rows
    .filter(({ def, r }) => (fn === "all" || def.fns.includes(fn)) && (op === "all" || def.ops.includes(op))
      && (status === "all" || r.status === status) && (source === "all" || r.source === source)
      && (!q || def.name.toLowerCase().includes(q.toLowerCase())))
    .sort((x, y) => rank[x.r.status] - rank[y.r.status] || x.def.name.localeCompare(y.def.name));
  const count = (s: Status) => shown.filter((x) => x.r.status === s).length;
  const live = shown.filter((x) => x.r.source === "live").length;
  const pick = (slug: string) => { haptic("selection"); setOpen(slug); };
  const detail = open ? kpiBySlug(open) : undefined;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
        <Sel label="Branch" value={branch} onChange={setBranch} options={[["all", "Group · all branches"], ...companyBranches.map((x) => [x.id, x.city] as [string, string])]} />
        <Sel label="Function" value={fn} onChange={setFn} options={[["all", "All functions"], ...functions.map((x) => [x.id, `${x.code} ${x.name}`] as [string, string])]} />
        <Sel label="Operation" value={op} onChange={setOp} options={[["all", "All operations"], ...operations.map((x) => [x.id, `${x.code} ${x.name}`] as [string, string])]} />
        <Sel label="Status" value={status} onChange={(v) => setStatus(v as typeof status)} options={STATUS.map((s) => [s, s === "all" ? "Any status" : kpiStatusText[s]!] as [string, string])} />
        <Sel label="Source" value={source} onChange={setSource} options={[["all", "Live and sample"], ["live", "Live from records"], ["sample", "Sample"]]} />
        <label className="block min-w-0 space-y-1"><span className="hud-label text-label-3">Search</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="KPI name" className={inp} /></label>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <Kpi label="KPIs in view" value={`${shown.length}`} sub={`of ${kpiCatalog.length} defined`} />
        <Kpi label="On target" value={`${count("onTime")}`} sub={pctOf(count("onTime"), shown.length)} tone={statusMeta.onTime.color} />
        <Kpi label="Near target" value={`${count("watch")}`} sub="within half a band" tone={count("watch") ? statusMeta.watch.color : undefined} />
        <Kpi label="Off target" value={`${count("critical")}`} sub="act on these first" tone={count("critical") ? statusMeta.critical.color : undefined} />
        <Kpi label="Live from records" value={`${live}`} sub={`${shown.length - live} sample · connect sources`} />
      </div>

      {detail && <Detail def={detail} ctx={ctx} branch={b} onClose={() => setOpen(null)} />}

      <section className="space-y-3" aria-label="Function scorecards">
        <SectionLabel code="01">Function scorecards · headline KPIs · {b ? companyBranches.find((x) => x.id === b)!.city : "group"}</SectionLabel>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {functions.filter((x) => fn === "all" || x.id === fn).map((x) => (
            <Scorecard key={x.id} title={`${x.code} · ${x.name}`} href={`/business/functions/${x.id}#tab=kpis`} sub={x.tier}
              rows={x.kpis.map((k) => kpiOf(k)!).map((def) => ({ def, r: read(def) }))} all={rows.filter((r) => r.def.fns.includes(x.id))} onPick={pick} branch={b} />
          ))}
        </div>
      </section>

      <section className="space-y-3" aria-label="Operation scorecards">
        <SectionLabel code="02">Operation scorecards · {operations.length} operations</SectionLabel>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {operations.filter((x) => op === "all" || x.id === op).map((x) => (
            <Scorecard key={x.id} title={`${x.code} · ${x.name}`} href={`/business/matrix`} sub={x.scope}
              rows={x.kpis.map((k) => kpiOf(k)!).map((def) => ({ def, r: read(def) }))} all={rows.filter((r) => r.def.ops.includes(x.id))} onPick={pick} branch={b} />
          ))}
        </div>
      </section>

      <section className="space-y-3" aria-label="All KPIs">
        <SectionLabel code="03">All KPIs · {shown.length} · off target first</SectionLabel>
        <div className="glass overflow-x-auto">
          <table className="w-full min-w-[760px] text-sm">
            <thead>
              <tr className="hud-label text-left text-label-3">
                <th className="px-3 py-2 font-normal">KPI</th><th className="px-2 py-2 text-right font-normal">Value</th><th className="px-2 py-2 text-right font-normal">Target</th>
                <th className="px-2 py-2 font-normal">12 months</th><th className="px-2 py-2 font-normal">Status</th><th className="px-2 py-2 font-normal">Source</th><th className="px-3 py-2 font-normal">Measured by</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-separator">
              {shown.map(({ def, r }) => (
                <tr key={def.key} id={`kpi-${def.slug}`} className="cursor-pointer hover:bg-white/[0.03]" onClick={() => pick(def.slug)}>
                  <td className="px-3 py-1.5"><button className="text-left hover:text-live" onClick={(e) => { e.stopPropagation(); pick(def.slug); }}>{def.name}</button>
                    {def.group && b && <span className="hud-label ml-1.5 text-label-3">group</span>}</td>
                  <td className="num px-2 py-1.5 text-right">{formatKpi(def, r.value)}</td>
                  <td className="num px-2 py-1.5 text-right text-label-3">{targetText(def, def.group ? null : b)}</td>
                  <td className="px-2 py-1.5"><Sparkline series={r.series} target={r.target} label={def.name} /></td>
                  <td className="px-2 py-1.5"><KpiStatus status={r.status} /></td>
                  <td className="px-2 py-1.5"><SourceTag source={r.source} /></td>
                  <td className="num px-3 py-1.5 text-[11px] text-label-3">{def.procs.slice(0, 3).map((id) => processOf(id).code).join(" · ")}{def.procs.length > 3 ? ` +${def.procs.length - 3}` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

const pctOf = (n: number, of: number) => (of ? `${Math.round((n / of) * 100)}% of view` : "—");

function Sel({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: [string, string][] }) {
  return (
    <label className="block min-w-0 space-y-1">
      <span className="hud-label text-label-3">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={inp}>
        {options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
}

// One function or operation: health across all its KPIs, then its headline KPIs with value, target and trend.
function Scorecard({ title, sub, href, rows, all, onPick, branch }: { title: string; sub: string; href: string; rows: Row[]; all: Row[]; onPick: (slug: string) => void; branch: string | null }) {
  const n = (s: Status) => all.filter((x) => x.r.status === s).length;
  const parts: [Status, number][] = [["onTime", n("onTime")], ["watch", n("watch")], ["critical", n("critical")], ["info", n("info")]];
  return (
    <article className="glass flex flex-col p-3">
      <header className="flex items-baseline justify-between gap-2">
        <Link href={href} className="font-display text-sm font-semibold uppercase tracking-[0.12em] hover:text-live">{title}</Link>
        <span className="hud-label text-label-3">{sub} · {all.length} KPIs</span>
      </header>
      <div className="mt-2 flex h-1.5 gap-[2px]" role="img" aria-label={parts.filter(([, c]) => c).map(([s, c]) => `${c} ${kpiStatusText[s]}`).join(", ")}>
        {parts.filter(([, c]) => c).map(([s, c]) => <span key={s} style={{ flexGrow: c, background: statusMeta[s].color }} />)}
      </div>
      <p className="hud-label mt-1 text-label-3">{parts.filter(([, c]) => c).map(([s, c]) => `${c} ${kpiStatusText[s]}`).join(" · ")}</p>
      <ul className="mt-2 divide-y divide-separator">
        {rows.map(({ def, r }) => {
          const { Icon, color } = statusMeta[r.status];
          return (
            <li key={def.key}>
              <button onClick={() => onPick(def.slug)} className="grid w-full grid-cols-[1fr_auto] items-center gap-x-2 py-1.5 text-left hover:text-live">
                <span className="truncate text-sm">{def.name}</span>
                <span className="num flex items-center justify-end gap-1 text-sm">
                  <Icon size={11} style={{ color }} aria-label={kpiStatusText[r.status]} />{formatKpi(def, r.value)}
                </span>
                <span className="hud-label truncate text-label-3">target {targetText(def, def.group ? null : branch)} · {r.source}</span>
                <Sparkline series={r.series} target={r.target} w={64} h={16} label={def.name} />
              </button>
            </li>
          );
        })}
      </ul>
    </article>
  );
}

function Detail({ def, ctx, branch, onClose }: { def: KpiDef; ctx: KpiCtx; branch: string | null; onClose: () => void }) {
  const r = readKpi(def, ctx, def.group ? null : branch)!;
  const byBranch = def.group ? [] : companyBranches.map((x) => { const y = readKpi(def, ctx, x.id)!; return { id: x.id, city: x.city, value: y.value, target: y.target, status: y.status }; });
  return (
    <section id={`kpi-${def.slug}`} aria-label={`${def.name} detail`} className="glass live space-y-4 p-4">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="hud-label text-live">KPI · {branch && !def.group ? companyBranches.find((x) => x.id === branch)!.city : "Group"}{def.group ? " · group-level" : ""}</p>
          <h2 className="font-display text-xl font-bold uppercase tracking-[0.1em]">{def.name}</h2>
        </div>
        <button onClick={onClose} aria-label="Close KPI detail" className="text-label-3 hover:text-label"><X size={16} aria-hidden /></button>
      </header>
      <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
        <p className="num text-4xl">{formatKpi(def, r.value)}</p>
        <p className="num text-sm text-label-2">target {targetText(def, def.group ? null : branch)}</p>
        <KpiStatus status={r.status} /><SourceTag source={r.source} />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[3fr_2fr]">
        <div>
          <p className="hud-label mb-1 text-label-3">Trend{r.source === "sample" ? " · sample, 12 months" : ""}</p>
          {r.series?.length ? <TrendChart def={def} series={r.series} target={r.target} /> : <p className="text-sm text-label-2">Live from the current records; history builds as the journal grows.</p>}
        </div>
        <div>
          <p className="hud-label mb-1 text-label-3">By branch</p>
          {byBranch.length ? <BranchBars def={def} rows={byBranch} /> : <p className="text-sm text-label-2">Measured for the group as a whole.</p>}
        </div>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm md:grid-cols-2">
        <div><dt className="hud-label text-label-3">How it is measured</dt><dd className="text-label-2">{def.how}</dd></div>
        <div><dt className="hud-label text-label-3">Unit · better</dt><dd className="text-label-2">{unitLabel[def.unit]} · {def.better === "up" ? "higher is better" : "lower is better"}{def.sum ? " · branches add up" : ""}</dd></div>
        <div><dt className="hud-label text-label-3">Measured by</dt><dd className="flex flex-wrap gap-x-2">
          {def.procs.length ? def.procs.map((id) => <Link key={id} href={`/business/processes/${id}`} className="num text-live hover:underline">{processOf(id).code} {processOf(id).title}</Link>) : <span className="text-label-3">—</span>}
        </dd></div>
        <div><dt className="hud-label text-label-3">Headline in</dt><dd className="text-label-2">
          {[...def.headline.fns.map((id) => functions.find((x) => x.id === id)!.name), ...def.headline.ops.map((id) => operations.find((x) => x.id === id)!.name)].join(" · ") || "Process KPI"}
        </dd></div>
      </dl>
    </section>
  );
}
