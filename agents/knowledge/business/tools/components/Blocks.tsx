import type { Block } from "@/lib/ops/types";

// Renders an imported document body (articles, procedures, templates). `fill` replaces {{field}} placeholders.
export function Blocks({ blocks, fill, className = "" }: { blocks: Block[]; fill?: (text: string) => React.ReactNode; className?: string }) {
  const t = (s: string) => (fill ? fill(s) : s);
  const out: React.ReactNode[] = [];
  let list: { d: number; text: string; b?: boolean }[] = [];
  const flush = (key: number) => {
    if (!list.length) return;
    out.push(
      <ul key={`l${key}`} className="space-y-1">
        {list.map((li, i) => (
          <li key={i} className="flex gap-2 text-sm leading-relaxed" style={{ paddingLeft: li.d * 16 }}>
            <span aria-hidden className="text-label-3">{li.d ? "–" : "›"}</span>
            <span className={li.b ? "font-semibold" : "text-label-2"}>{t(li.text)}</span>
          </li>
        ))}
      </ul>,
    );
    list = [];
  };
  blocks.forEach((b, i) => {
    if (b.t === "li") { list.push(b); return; }
    flush(i);
    if (b.t === "h") out.push(<h3 key={i} className="pt-3 font-display text-lg font-semibold uppercase tracking-wider first:pt-0">{t(b.text)}</h3>);
    else if (b.t === "p") out.push(<p key={i} className="whitespace-pre-line text-sm leading-relaxed text-label-2">{t(b.text)}</p>);
    else if (b.t === "code") out.push(<pre key={i} className="overflow-x-auto border border-line bg-inset p-3 font-mono text-xs text-label-2">{b.text}</pre>);
    else if (b.t === "table") out.push(
      <div key={i} className="overflow-x-auto border border-line">
        <table className="w-full border-collapse text-left text-sm">
          <tbody>
            {b.rows.map((r, j) => (
              <tr key={j} className={`border-b border-separator ${j === 0 ? "bg-inset font-semibold" : ""}`}>
                {r.map((c, k) => <td key={k} className="max-w-[28rem] px-2 py-1.5 align-top text-label-2">{t(/^Col \d+$/.test(c) ? "" : c)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>,
    );
  });
  flush(blocks.length);
  return <div className={`space-y-2 ${className}`}>{out}</div>;
}

export function LangTag({ lang }: { lang?: string }) {
  return lang === "it" ? <span className="hud-label border border-line px-1.5 py-0.5 text-label-3" title="Body in Italian (Italian-law document)">IT</span> : null;
}

export const disclaimerText = {
  tax: "Sample rates · verify with your accountant · not tax advice",
  legal: "Draft · review with counsel before use",
  finance: "Sample figures · a model, not financial advice",
} as const;
