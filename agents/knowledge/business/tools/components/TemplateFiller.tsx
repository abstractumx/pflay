"use client";

import { Copy, Download, Printer } from "lucide-react";
import { useState } from "react";
import { Blocks } from "@/components/ops/Blocks";
import { download, fillNode, toMarkdown } from "@/lib/ops/fill";
import type { Block, Field } from "@/lib/ops/types";
import { haptic } from "@/lib/haptics";

// Document template: fill the fields, read the live preview, then copy, download (.md) or print.
// Nothing is stored or sent; values live in this page only.
export default function TemplateFiller({ title, fields, blocks, initial = {} }: { title: string; fields: Field[]; blocks: Block[]; initial?: Record<string, string> }) {
  const [values, setValues] = useState<Record<string, string>>(initial);
  const [copied, setCopied] = useState(false);
  const labels = Object.fromEntries(fields.map((f) => [f.key, f.label]));
  const filled = fields.filter((f) => values[f.key]?.trim()).length;
  const md = () => toMarkdown(title, blocks, values, labels);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,24rem)_1fr]">
      <form className="glass space-y-3 self-start p-4 print:hidden" onSubmit={(e) => e.preventDefault()} aria-label="Fields">
        <p className="hud-label flex justify-between text-label-2"><span>Fields</span><span className="num">{filled}/{fields.length}</span></p>
        {fields.length === 0 && <p className="text-sm text-label-3">This template has no placeholders; edit the copy after downloading.</p>}
        <div className="max-h-[70vh] space-y-2.5 overflow-y-auto pr-1">
          {fields.map((f) => (
            <label key={f.key} className="block space-y-1">
              <span className="hud-label block text-label-3">{f.label}</span>
              <input value={values[f.key] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                className="w-full border border-line bg-black px-2 py-1.5 font-mono text-sm outline-none focus:border-live" />
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" onClick={async () => { await navigator.clipboard.writeText(md()); haptic("success"); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
            className="hud-label inline-flex items-center gap-1 border border-line px-2.5 py-1.5 text-label-2 hover:border-live hover:text-live"><Copy size={12} aria-hidden /> {copied ? "Copied" : "Copy"}</button>
          <button type="button" onClick={() => download(`${title.replace(/[^\w]+/g, "-").toLowerCase()}.md`, md())}
            className="hud-label inline-flex items-center gap-1 border border-line px-2.5 py-1.5 text-label-2 hover:border-live hover:text-live"><Download size={12} aria-hidden /> .md</button>
          <button type="button" onClick={() => window.print()}
            className="hud-label inline-flex items-center gap-1 border border-line px-2.5 py-1.5 text-label-2 hover:border-live hover:text-live"><Printer size={12} aria-hidden /> Print</button>
        </div>
      </form>
      <article className="glass p-5" aria-label="Preview">
        <Blocks blocks={blocks} fill={(t) => fillNode(t, values, labels)} />
      </article>
    </div>
  );
}
