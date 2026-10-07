"use client";

import { useState } from "react";
import { StatusPill } from "@/components/ui";
import { eur, fx, pc } from "@/lib/ops/tools/types";
import { haptic } from "@/lib/haptics";

// Custom Business tools whose data comes from the server page (registers and imported question banks).

const inp = "w-full border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none focus:border-live";
const numIn = (v: number, set: (n: number) => void, label: string) => (
  <input type="number" aria-label={label} value={v} onChange={(e) => set(Number(e.target.value) || 0)} className={`${inp} text-right`} />
);

// ── Scorecard pre-money valuation ───────────────────────────────────────────
export interface Scorecard { factors: { name: string; weight: number; describe: string }[]; questions: Record<string, { group: string; questions: string[] }[]> }
export function ScorecardValuation({ data }: { data: Scorecard }) {
  const [avg, setAvg] = useState(2000000);
  const [scores, setScores] = useState(data.factors.map(() => 100));
  const [open, setOpen] = useState<number | null>(0);
  const wsum = data.factors.reduce((s, f) => s + f.weight, 0);
  const factor = data.factors.reduce((s, f, i) => s + f.weight * (scores[i] / 100), 0) / (wsum || 1);
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,30rem)_1fr]">
      <div className="glass space-y-3 self-start p-4">
        <label className="block space-y-1"><span className="hud-label text-label-3">Average pre-money of comparable startups (€)</span>{numIn(avg, setAvg, "Average pre-money")}</label>
        {data.factors.map((f, i) => (
          <label key={f.name} className="block space-y-1">
            <span className="hud-label flex justify-between text-label-3"><span>{f.name} · weight {pc(f.weight, 0)}</span><span className="num">{scores[i]}% of average</span></span>
            <input type="range" min={0} max={150} step={5} value={scores[i]} onChange={(e) => setScores((s) => s.map((x, j) => (j === i ? Number(e.target.value) : x)))} className="w-full accent-[var(--live)]" aria-label={`${f.name} score`} />
            <span className="block text-xs text-label-3">{f.describe}</span>
          </label>
        ))}
      </div>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="glass p-3"><p className="hud-label text-label-3">Scorecard factor</p><p className="num text-2xl">{fx(factor, 3)}×</p></div>
          <div className="glass p-3"><p className="hud-label text-label-3">Pre-money valuation</p><p className="num text-2xl text-live">{eur(avg * factor)}</p></div>
        </div>
        {Math.abs(wsum - 1) > 0.001 && <p className="font-mono text-[11px] uppercase text-watch">Weights in the source add to {pc(wsum, 0)}; the factor is normalised to 100%.</p>}
        <p className="hud-label text-label-2">Question bank</p>
        {Object.entries(data.questions).map(([code, groups], k) => (
          <details key={code} open={open === k} onToggle={(e) => { if ((e.target as HTMLDetailsElement).open) setOpen(k); }} className="glass p-3">
            <summary className="cursor-pointer font-semibold">{data.factors[Number(code.slice(2)) - 1]?.name ?? code}</summary>
            {groups.map((g) => (
              <div key={g.group} className="mt-2"><p className="hud-label text-label-3">{g.group}</p>
                <ul className="mt-1 space-y-1 text-sm text-label-2">{g.questions.map((q) => <li key={q}>› {q}</li>)}</ul></div>
            ))}
          </details>
        ))}
      </div>
    </div>
  );
}

// ── Lead qualification ──────────────────────────────────────────────────────
export interface Frameworks { frameworks: Record<string, { title: string; criteria: { name: string; ask: string }[] }>; methods: string[] }
export function Qualification({ data }: { data: Frameworks }) {
  const names = Object.keys(data.frameworks);
  const [fw, setFw] = useState(names[0]);
  const [score, setScore] = useState<Record<string, number>>({});
  const f = data.frameworks[fw];
  const total = f.criteria.reduce((s, c) => s + (score[`${fw}:${c.name}`] ?? 0), 0), max = f.criteria.length * 2;
  const ratio = max ? total / max : 0;
  const verdict = ratio >= 0.75 ? { s: "onTime" as const, t: "Pursue" } : ratio >= 0.4 ? { s: "watch" as const, t: "Nurture" } : { s: "critical" as const, t: "Drop or park" };
  return (
    <div className="space-y-4">
      <div role="radiogroup" aria-label="Framework" className="flex flex-wrap border border-line p-0.5">
        {names.map((n) => <button key={n} role="radio" aria-checked={fw === n} onClick={() => { haptic("selection"); setFw(n); }} className={`hud-label px-2.5 py-1.5 ${fw === n ? "bg-live/15 text-live" : "text-label-2"}`}>{n}</button>)}
      </div>
      <p className="text-sm text-label-2">{f.title}</p>
      <ul className="glass divide-y divide-separator">
        {f.criteria.map((c) => {
          const k = `${fw}:${c.name}`;
          return (
            <li key={k} className="grid grid-cols-1 gap-2 px-3 py-2 md:grid-cols-[1fr_auto] md:items-center">
              <span><span className="font-semibold">{c.name}</span><span className="block text-xs text-label-3">{c.ask}</span></span>
              <span role="radiogroup" aria-label={c.name} className="flex gap-1">
                {["No", "Partly", "Yes"].map((l, i) => (
                  <button key={l} role="radio" aria-checked={(score[k] ?? 0) === i} onClick={() => setScore((s) => ({ ...s, [k]: i }))}
                    className={`hud-label border px-2 py-1 ${(score[k] ?? 0) === i ? "border-live text-live" : "border-line text-label-3"}`}>{l}</button>
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="flex items-center gap-3"><span className="num text-xl">{total}/{max}</span><StatusPill status={verdict.s} text={verdict.t} /></p>
      <details className="glass p-3"><summary className="hud-label cursor-pointer text-label-2">Other sales methods</summary>
        <ul className="mt-2 space-y-1 text-sm text-label-2">{data.methods.map((m) => <li key={m}>› {m}</li>)}</ul></details>
    </div>
  );
}

// ── Risk heat map ───────────────────────────────────────────────────────────
export function RiskScore({ columns, rows }: { columns: string[]; rows: string[][] }) {
  const ci = (re: RegExp) => columns.findIndex((c) => re.test(c));
  const [cD, cF, cS, cM] = [ci(/descr/i), ci(/freq/i), ci(/sever/i), ci(/mitig/i)];
  const scale = (s: string, kind: "f" | "s") => {
    const n = Number(String(s).replace(",", ".").match(/[\d.]+/)?.[0]);
    if (Number.isFinite(n) && n > 0) return kind === "f" ? Math.min(5, Math.max(1, Math.ceil(Math.log10(n + 1) * 2.2))) : Math.min(5, Math.max(1, Math.round(n)));
    const t = s.toLowerCase();
    return /very high|critical|catastroph/.test(t) ? 5 : /high/.test(t) ? 4 : /medium|moderate/.test(t) ? 3 : /low/.test(t) ? 2 : 1;
  };
  const [extra, setExtra] = useState<{ name: string; f: number; s: number }[]>([]);
  const items = [...rows.filter((r) => r[cD]).map((r) => ({ name: r[cD], f: scale(r[cF] ?? "", "f"), s: scale(r[cS] ?? "", "s"), m: cM >= 0 ? r[cM] : "" })), ...extra.map((e) => ({ ...e, m: "" }))];
  const [name, setName] = useState(""); const [f, setF] = useState(3); const [s, setS] = useState(3);
  const tone = (n: number) => (n >= 15 ? "var(--critical)" : n >= 8 ? "var(--delayed)" : n >= 4 ? "var(--watch)" : "var(--on-time)");
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,26rem)_1fr]">
      <div className="space-y-3 self-start">
        <div className="glass grid grid-cols-[1.5rem_repeat(5,1fr)] gap-1 p-3" role="img" aria-label="Risk heat map, frequency by severity">
          {[5, 4, 3, 2, 1].map((fr) => [
            <span key={`l${fr}`} className="num self-center text-[10px] text-label-3">{fr}</span>,
            ...[1, 2, 3, 4, 5].map((sv) => {
              const n = items.filter((x) => x.f === fr && x.s === sv).length;
              return <span key={`${fr}${sv}`} className="num flex aspect-square items-center justify-center text-sm" style={{ background: `color-mix(in srgb, ${tone(fr * sv)} ${n ? 35 : 10}%, transparent)` }}>{n || ""}</span>;
            }),
          ])}
          <span />{[1, 2, 3, 4, 5].map((sv) => <span key={sv} className="num text-center text-[10px] text-label-3">{sv}</span>)}
        </div>
        <p className="font-mono text-[10.5px] uppercase text-label-3">Rows: frequency 1–5 · columns: severity 1–5 · score = frequency × severity</p>
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) { setExtra((x) => [...x, { name: name.trim(), f, s }]); setName(""); haptic("success"); } }} className="glass space-y-2 p-3">
          <p className="hud-label text-label-2">Add a risk</p>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Description" aria-label="Risk description" className={inp} />
          <div className="grid grid-cols-2 gap-2">
            <label className="hud-label text-label-3">Frequency {numIn(f, (n) => setF(Math.min(5, Math.max(1, n))), "Frequency")}</label>
            <label className="hud-label text-label-3">Severity {numIn(s, (n) => setS(Math.min(5, Math.max(1, n))), "Severity")}</label>
          </div>
          <button className="hud-label bg-live px-3 py-1.5 font-bold text-black">Add</button>
        </form>
      </div>
      <ul className="glass divide-y divide-separator">
        {[...items].sort((a, b) => b.f * b.s - a.f * a.s).map((x, i) => (
          <li key={i} className="flex gap-3 px-3 py-2 text-sm">
            <span className="num w-8 shrink-0 text-center" style={{ color: tone(x.f * x.s) }}>{x.f * x.s}</span>
            <span className="min-w-0 flex-1">{x.name}{x.m && <span className="block text-xs text-label-3">Mitigation: {x.m}</span>}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Deductible expenses ─────────────────────────────────────────────────────
export function DeductibleExpenses({ columns, rows }: { columns: string[]; rows: string[][] }) {
  const ci = (re: RegExp) => columns.findIndex((c) => re.test(c));
  const [cT, cD, cV] = [ci(/tipolog/i), ci(/deducib/i), ci(/detraib/i)];
  const p = (s: string) => { const n = Number(String(s ?? "").replace(",", ".").replace("%", "")); return Number.isFinite(n) ? (n > 1 ? n / 100 : n) : 0; };
  const cats = rows.filter((r) => r[cT]).map((r) => ({ name: r[cT], ded: p(r[cD]), vat: p(r[cV]) }));
  const [amounts, setAmounts] = useState<Record<string, number>>({});
  const [vatRate, setVatRate] = useState(22);
  const rowsOut = cats.map((c) => {
    const a = amounts[c.name] ?? 0, vat = a * vatRate / 100, ded = a * c.ded, rec = vat * c.vat;
    return { ...c, a, vat, ded, rec, net: a + vat - rec };
  });
  const tot = (k: "a" | "ded" | "rec" | "net") => rowsOut.reduce((s, r) => s + r[k], 0);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {([["Expenses (net of VAT)", tot("a")], ["Deductible", tot("ded")], ["VAT recovered", tot("rec")], ["Real cost", tot("net")]] as const).map(([l, v]) => (
          <div key={l} className="glass p-3"><p className="hud-label text-label-3">{l}</p><p className="num text-xl">{eur(v)}</p></div>
        ))}
      </div>
      <label className="hud-label flex w-48 items-center gap-2 text-label-3">VAT % {numIn(vatRate, setVatRate, "VAT rate")}</label>
      <div className="glass overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="border-b border-line">{["Category", "Deductible", "VAT recoverable", "Amount (€, excl. VAT)", "Deduction", "VAT back", "Real cost"].map((h, i) => <th key={h} className={`hud-label px-3 py-2 font-normal text-label-3 ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
          <tbody>
            {rowsOut.map((r) => (
              <tr key={r.name} className="border-b border-separator text-label-2">
                <td className="px-3 py-1.5">{r.name}</td><td className="num px-3 text-right">{pc(r.ded, 0)}</td><td className="num px-3 text-right">{pc(r.vat, 0)}</td>
                <td className="w-36 px-3 py-1">{numIn(r.a, (n) => setAmounts((x) => ({ ...x, [r.name]: n })), `${r.name} amount`)}</td>
                <td className="num px-3 text-right">{eur(r.ded)}</td><td className="num px-3 text-right">{eur(r.rec)}</td><td className="num px-3 text-right">{eur(r.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ── Innovative startup plan ─────────────────────────────────────────────────
export function StartupPlan({ columns, rows }: { columns: string[]; rows: string[][] }) {
  const ci = (re: RegExp) => columns.findIndex((c) => re.test(c));
  const [cId, cR, cN] = [ci(/^id$/i), ci(/requisit/i), ci(/note/i)];
  const [met, setMet] = useState<Record<number, boolean>>({});
  const [dayCost, setDayCost] = useState(600), [hours, setHours] = useState(8);
  const [clients, setClients] = useState(20), [perClient, setPerClient] = useState(12000), [pen, setPen] = useState(60), [risk, setRisk] = useState(20), [growth, setGrowth] = useState(40);
  const years = [0, 1, 2, 3, 4].map((i) => clients * (1 + growth / 100) ** i * perClient * pen / 100 * (1 - risk / 100));
  const mandatory = rows.filter((r) => /^M/.test(r[cId] ?? ""));
  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <section className="space-y-2">
        <p className="hud-label text-label-2">Requirements · {Object.values(met).filter(Boolean).length}/{rows.length} met · {mandatory.length} mandatory</p>
        <ul className="glass divide-y divide-separator">
          {rows.map((r, i) => (
            <li key={i}><label className="flex gap-3 px-3 py-2 text-sm">
              <input type="checkbox" checked={!!met[i]} onChange={(e) => setMet((m) => ({ ...m, [i]: e.target.checked }))} className="mt-0.5 accent-[var(--live)]" />
              <span className="num w-10 shrink-0 text-[11px] text-label-3">{r[cId]}</span>
              <span className="flex-1">{r[cR]}{cN >= 0 && r[cN] && <span className="block text-xs text-label-3">{r[cN]}</span>}</span>
            </label></li>
          ))}
        </ul>
      </section>
      <section className="space-y-3">
        <div className="glass grid grid-cols-2 gap-3 p-4">
          <label className="hud-label text-label-3">Day cost (€) {numIn(dayCost, setDayCost, "Day cost")}</label>
          <label className="hud-label text-label-3">Hours / day {numIn(hours, setHours, "Hours per day")}</label>
          <p className="col-span-2 text-sm">Rate per hour: <span className="num text-live">{eur(hours ? dayCost / hours : 0, true)}</span></p>
        </div>
        <div className="glass grid grid-cols-2 gap-3 p-4">
          <label className="hud-label text-label-3">Clients · year 1 {numIn(clients, setClients, "Clients")}</label>
          <label className="hud-label text-label-3">Revenue / client (€) {numIn(perClient, setPerClient, "Revenue per client")}</label>
          <label className="hud-label text-label-3">Market penetration % {numIn(pen, setPen, "Penetration")}</label>
          <label className="hud-label text-label-3">Risk % {numIn(risk, setRisk, "Risk")}</label>
          <label className="hud-label text-label-3">Client growth / year % {numIn(growth, setGrowth, "Growth")}</label>
        </div>
        <ul className="glass divide-y divide-separator">
          {years.map((y, i) => <li key={i} className="flex justify-between px-3 py-2 text-sm"><span>Year {i + 1}</span><span className="num">{eur(y)}</span></li>)}
          <li className="flex justify-between px-3 py-2 font-semibold"><span>Five years</span><span className="num">{eur(years.reduce((a, b) => a + b, 0))}</span></li>
        </ul>
        <p className="font-mono text-[10.5px] uppercase text-label-3">Expected revenue = clients × revenue per client × penetration × (1 − risk)</p>
      </section>
    </div>
  );
}
