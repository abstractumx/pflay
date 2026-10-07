"use client";

import Link from "next/link";
import { useState } from "react";
import { StatusPill } from "@/components/ui";
import TemplateFiller from "@/components/ops/TemplateFiller";
import { eur } from "@/lib/ops/tools/types";
import type { Block, Field } from "@/lib/ops/types";
import { haptic } from "@/lib/haptics";

// Incorporation kit for a single-member SRL (Italian law). One register of parameters [P-xx] and eight structural
// options [OPT-xx] is the single source of values: the bylaws, the deed and Allegati are filled from it. Automatic
// coherence checks mirror the register's sheet 08; the 34 duties are the "Incorporation checklist" process.

export interface Kit {
  params: { code: string; section: string; name: string; instruction: string; format: string; required: string; statute: string; deed: string; annexes: string }[];
  options: { code: string; subject: string; alternatives: { key: string; label: string }[]; activates: string; statute: string; deed: string; law: string; note: string }[];
  crossref: { topic: string; statute: string; deed: string; params: string; options: string; law: string }[];
  clauses: { id: string; category: string; name: string; description: string; status: string; where: string; single: string; note: string }[];
  costs: { item: string; min: number; max: number; note: string }[];
  manualChecks: { check: string; ref: string }[];
}
export interface KitDoc { id: string; title: string; fields: Field[]; blocks: Block[] }

const tabs = ["Parameters", "Options", "Checks", "Costs", "Clauses", "Documents"] as const;

const paramStatus = (required: string, value: string) =>
  value.trim() ? "OK" : required.startsWith("Condizionato") ? "Conditional" : required === "Facoltativo" ? "Optional" : "To fill";

export default function IncorporationKit({ kit, docs }: { kit: Kit; docs: KitDoc[] }) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("Parameters");
  const [values, setValues] = useState<Record<string, string>>({});
  const [choice, setChoice] = useState<Record<string, string>>({});
  const [manual, setManual] = useState<Record<number, boolean>>({});
  const [costs, setCosts] = useState(kit.costs.map((c) => (c.min + c.max) / 2));
  const [doc, setDoc] = useState(docs[0]?.id ?? "");

  const missing = kit.params.filter((p) => paramStatus(p.required, values[p.code] ?? "") === "To fill").length;
  const unselected = kit.options.filter((o) => !choice[o.code]).length;
  const total = costs.reduce((a, b) => a + b, 0);
  const sections = [...new Set(kit.params.map((p) => p.section))];
  const checks = [
    { label: "Mandatory parameters still empty", value: String(missing), ok: missing === 0 },
    { label: "Structural options not selected", value: String(unselected), ok: unselected === 0 },
    { label: "Parameters in the register", value: String(kit.params.length), ok: kit.params.length > 0 },
    { label: "Options in the matrix", value: String(kit.options.length), ok: true },
    { label: "Clauses in the library", value: String(kit.clauses.length), ok: true },
    { label: "Estimated incorporation cost", value: eur(total), ok: true },
    { label: "Manual checks done", value: `${Object.values(manual).filter(Boolean).length}/${kit.manualChecks.length}`, ok: Object.values(manual).filter(Boolean).length === kit.manualChecks.length },
  ];
  const current = docs.find((d) => d.id === doc);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Parameters to fill" value={String(missing)} tone={missing ? "text-watch" : "text-on-time"} />
        <Stat label="Options to choose" value={String(unselected)} tone={unselected ? "text-watch" : "text-on-time"} />
        <Stat label="Estimated cost" value={eur(total)} />
        <Stat label="Duties" value="34" sub={<Link href="/business/processes/incorporation" className="text-live">Checklist →</Link>} />
      </div>
      <div role="tablist" aria-label="Kit" className="flex flex-wrap border border-line p-0.5">
        {tabs.map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} onClick={() => { haptic("selection"); setTab(t); }}
            className={`hud-label px-2.5 py-1.5 ${tab === t ? "bg-live/15 text-live" : "text-label-2 hover:text-label"}`}>{t}</button>
        ))}
      </div>

      {tab === "Parameters" && sections.map((s) => (
        <section key={s} className="space-y-1.5">
          <p className="hud-label text-label-2">{s}</p>
          <ul className="glass divide-y divide-separator">
            {kit.params.filter((p) => p.section === s).map((p) => {
              const st = paramStatus(p.required, values[p.code] ?? "");
              return (
                <li key={p.code} className="grid grid-cols-1 gap-2 px-3 py-2 md:grid-cols-[5rem_1fr_minmax(0,18rem)_6.5rem] md:items-center">
                  <span className="num text-[11px] text-label-3">{p.code}</span>
                  <span className="min-w-0"><span className="block text-sm font-semibold">{p.name}</span><span className="block text-xs text-label-3">{p.instruction}</span></span>
                  <input aria-label={`${p.code} ${p.name}`} value={values[p.code] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [p.code]: e.target.value }))}
                    placeholder={p.format} className="w-full border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none focus:border-live" />
                  <StatusPill status={st === "OK" ? "onTime" : st === "To fill" ? "watch" : "info"} text={st} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {tab === "Options" && (
        <ul className="space-y-3">
          {kit.options.map((o) => (
            <li key={o.code} className="glass space-y-2 p-3">
              <p className="flex flex-wrap items-center gap-2"><span className="num text-[11px] text-label-3">{o.code}</span><span className="font-semibold">{o.subject}</span>
                <span className="ml-auto"><StatusPill status={choice[o.code] ? "onTime" : "watch"} text={choice[o.code] ? `Option ${choice[o.code]}` : "Choose"} /></span></p>
              <div role="radiogroup" aria-label={o.subject} className="flex flex-wrap gap-1.5">
                {o.alternatives.map((a) => (
                  <button key={a.key} role="radio" aria-checked={choice[o.code] === a.key} onClick={() => setChoice((c) => ({ ...c, [o.code]: a.key }))}
                    className={`border px-2.5 py-1.5 text-left text-sm ${choice[o.code] === a.key ? "border-live bg-live/10 text-live" : "border-line text-label-2 hover:text-label"}`}>
                    <span className="num mr-1.5">{a.key}</span>{a.label}
                  </button>
                ))}
              </div>
              <p className="font-mono text-[10.5px] uppercase text-label-3">Activates {o.activates || "—"} · Bylaws {o.statute} · Deed {o.deed} · {o.law}</p>
              {o.note && <p className="text-xs text-label-3">{o.note}</p>}
            </li>
          ))}
        </ul>
      )}

      {tab === "Checks" && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ul className="glass divide-y divide-separator self-start">
            {checks.map((c) => (
              <li key={c.label} className="flex items-center gap-3 px-3 py-2 text-sm"><span className="flex-1">{c.label}</span><span className="num">{c.value}</span>
                <StatusPill status={c.ok ? "onTime" : "watch"} text={c.ok ? "OK" : "To resolve"} /></li>
            ))}
          </ul>
          <ul className="glass divide-y divide-separator">
            {kit.manualChecks.map((c, i) => (
              <li key={i}><label className="flex gap-3 px-3 py-2 text-sm">
                <input type="checkbox" checked={!!manual[i]} onChange={(e) => setManual((m) => ({ ...m, [i]: e.target.checked }))} className="mt-0.5 accent-[var(--live)]" />
                <span className="flex-1">{c.check}<span className="block font-mono text-[10px] uppercase text-label-3">{c.ref}</span></span>
              </label></li>
            ))}
          </ul>
        </div>
      )}

      {tab === "Costs" && (
        <ul className="glass divide-y divide-separator">
          {kit.costs.map((c, i) => (
            <li key={c.item} className="grid grid-cols-1 gap-2 px-3 py-2 md:grid-cols-[1fr_9rem_9rem] md:items-center">
              <span className="text-sm">{c.item}<span className="block text-xs text-label-3">{c.note}</span></span>
              <span className="num text-xs text-label-3">{eur(c.min)} – {eur(c.max)}</span>
              <input type="number" aria-label={`${c.item} estimate`} value={costs[i]} onChange={(e) => setCosts((x) => x.map((y, j) => (j === i ? Number(e.target.value) || 0 : y)))}
                className="w-full border border-line bg-black px-2 py-1.5 text-right font-mono text-sm outline-none focus:border-live" />
            </li>
          ))}
          <li className="flex justify-between px-3 py-2 font-semibold"><span>Total estimate</span><span className="num">{eur(total)}</span></li>
        </ul>
      )}

      {tab === "Clauses" && (
        <div className="glass overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="border-b border-line">{["#", "Category", "Clause", "Status", "Where", "Single member"].map((h) => <th key={h} className="hud-label px-3 py-2 font-normal text-label-3">{h}</th>)}</tr></thead>
            <tbody>
              {kit.clauses.map((c) => (
                <tr key={c.id} className="border-b border-separator align-top text-label-2">
                  <td className="num px-3 py-1.5">{c.id.replace(/\.0$/, "")}</td><td className="px-3 py-1.5">{c.category}</td>
                  <td className="px-3 py-1.5"><span className="text-label">{c.name}</span><span className="block text-xs text-label-3">{c.description}</span></td>
                  <td className="px-3 py-1.5">{c.status}</td><td className="px-3 py-1.5">{c.where}</td><td className="px-3 py-1.5">{c.single}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "Documents" && (
        <div className="space-y-3">
          <div role="radiogroup" aria-label="Document" className="flex flex-wrap gap-1.5">
            {docs.map((d) => (
              <button key={d.id} role="radio" aria-checked={doc === d.id} onClick={() => setDoc(d.id)}
                className={`hud-label border px-2.5 py-1.5 ${doc === d.id ? "border-live text-live" : "border-line text-label-2"}`}>{d.title}</button>
            ))}
          </div>
          <p className="font-mono text-[11px] uppercase text-label-3">Filled from the parameters above; edits here apply to this document only.</p>
          {current && <TemplateFiller key={current.id + JSON.stringify(values)} title={current.title} fields={current.fields} blocks={current.blocks} initial={values} />}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone = "", sub }: { label: string; value: string; tone?: string; sub?: React.ReactNode }) {
  return (
    <div className="glass space-y-1 p-3">
      <p className="hud-label text-label-3">{label}</p>
      <p className={`num text-xl ${tone}`}>{value}</p>
      {sub && <p className="hud-label">{sub}</p>}
    </div>
  );
}
