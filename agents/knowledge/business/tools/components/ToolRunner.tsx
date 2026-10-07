"use client";

import { Plus, RotateCcw, X } from "lucide-react";
import { useState } from "react";
import { toolOf } from "@/lib/ops/tools";
import { isCalc, type Input, type Line, type Output, type Values } from "@/lib/ops/tools/types";

// Generic calculator UI: inputs on the left, KPIs and tables on the right, recomputed on every change.
// The tool definition is looked up client-side by id (functions can't cross the server boundary).

const inp = "w-full border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none [color-scheme:dark] focus:border-live";
const defaults = (inputs: Input[]): Values => Object.fromEntries(inputs.map((i) => [i.key, i.kind === "lines" ? i.default.map((l) => ({ ...l })) : i.default]));
const unit = (k: string) => (k === "money" ? "€" : k === "percent" ? "%" : "");

export default function ToolRunner({ id }: { id: string }) {
  const tool = toolOf(id);
  const calc = tool && isCalc(tool) ? tool : null;
  const [values, setValues] = useState<Values>(() => (calc ? defaults(calc.inputs) : {}));
  if (!calc) return null;
  let out: Output;
  try { out = calc.run(values); } catch { out = { notes: ["Check the inputs."] }; }
  const set = (k: string, v: Values[string]) => setValues((x) => ({ ...x, [k]: v }));

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,26rem)_1fr]">
      <form className="glass space-y-3 self-start p-4" onSubmit={(e) => e.preventDefault()} aria-label="Inputs">
        <div className="flex items-center justify-between">
          <p className="hud-label text-label-2">Inputs</p>
          <button type="button" onClick={() => setValues(defaults(calc.inputs))} className="hud-label inline-flex items-center gap-1 text-label-3 hover:text-live"><RotateCcw size={11} aria-hidden /> Reset</button>
        </div>
        {calc.inputs.map((i) => <Field key={i.key} input={i} value={values[i.key]} onChange={(v) => set(i.key, v)} />)}
      </form>
      <section className="space-y-4" aria-live="polite">
        {out.kpis && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 2xl:grid-cols-4">
            {out.kpis.map((k) => (
              <div key={k.label} className="glass space-y-1 p-3">
                <p className="hud-label text-label-3">{k.label}</p>
                <p className={`num text-xl ${k.tone === "bad" ? "text-critical" : k.tone === "watch" ? "text-watch" : k.tone === "good" ? "text-on-time" : ""}`}>{k.value}</p>
                {k.sub && <p className="font-mono text-[10.5px] uppercase text-label-3">{k.sub}</p>}
              </div>
            ))}
          </div>
        )}
        {out.tables?.map((t) => (
          <div key={t.title} className="space-y-1.5">
            <p className="hud-label text-label-2">{t.title}</p>
            <div className="glass overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead><tr className="border-b border-line">{t.columns.map((c, i) => <th key={i} className={`hud-label px-3 py-2 font-normal text-label-3 ${i ? "text-right" : "text-left"}`}>{c}</th>)}</tr></thead>
                <tbody>
                  {t.rows.map((r, j) => (
                    <tr key={j} className={`border-b border-separator ${t.strong?.includes(j) ? "font-semibold" : "text-label-2"}`}>
                      {r.map((c, i) => <td key={i} className={`px-3 py-1.5 ${i ? "num text-right" : ""}`}>{c}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
        {out.notes?.map((n) => <p key={n} className="font-mono text-[11px] uppercase leading-relaxed text-label-3">{n}</p>)}
      </section>
    </div>
  );
}

function Field({ input, value, onChange }: { input: Input; value: Values[string]; onChange: (v: Values[string]) => void }) {
  if (input.kind === "lines") return <LinesField input={input} value={value as Line[]} onChange={onChange} />;
  return (
    <label className="block space-y-1">
      <span className="hud-label flex justify-between text-label-3"><span>{input.label}</span>{input.kind !== "select" && <span>{unit(input.kind)}</span>}</span>
      {input.kind === "select" ? (
        <select value={String(value)} onChange={(e) => onChange(e.target.value)} className={inp}>
          {input.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      ) : (
        <input type="number" inputMode="decimal" step={input.step ?? (input.kind === "int" ? 1 : "any")} value={Number(value)} onChange={(e) => onChange(e.target.value === "" ? 0 : Number(e.target.value))} className={inp} />
      )}
      {input.hint && <span className="block font-mono text-[10px] uppercase text-label-3">{input.hint}</span>}
    </label>
  );
}

function LinesField({ input, value, onChange }: { input: Extract<Input, { kind: "lines" }>; value: Line[]; onChange: (v: Line[]) => void }) {
  const edit = (i: number, k: string, v: string, numeric: boolean) => onChange(value.map((l, j) => (j === i ? { ...l, [k]: numeric ? Number(v) || 0 : v } : l)));
  const blank = Object.fromEntries(input.columns.map((c) => [c.key, c.kind === "text" ? "" : 0]));
  return (
    <fieldset className="space-y-1.5">
      <legend className="hud-label text-label-3">{input.label}</legend>
      <div className="max-h-96 space-y-1 overflow-auto pr-1">
        {value.map((l, i) => (
          <div key={i} className="flex w-max min-w-full items-center gap-1">
            {input.columns.map((c) => (
              <input key={c.key} aria-label={`${c.label} ${i + 1}`} title={c.label} type={c.kind === "text" ? "text" : "number"} value={String(l[c.key] ?? "")}
                onChange={(e) => edit(i, c.key, e.target.value, c.kind !== "text")}
                className={`${inp} ${c.kind === "text" ? "w-44 flex-[3]" : "w-24 flex-[2] text-right"}`} />
            ))}
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Remove line ${i + 1}`} className="shrink-0 p-1 text-label-3 hover:text-critical"><X size={12} /></button>
          </div>
        ))}
      </div>
      <p className="hud-label flex justify-between text-label-3">
        <span>{input.columns.map((c) => c.label).join(" · ")}</span>
        <button type="button" onClick={() => onChange([...value, { ...blank }])} className="inline-flex items-center gap-1 text-live"><Plus size={11} aria-hidden /> Line</button>
      </p>
    </fieldset>
  );
}
