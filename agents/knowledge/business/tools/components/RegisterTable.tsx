"use client";

import { Search } from "lucide-react";
import { useState } from "react";

// A register: searchable, sortable table. Columns named "Col n" in the source show without a header.
export default function RegisterTable({ columns, rows }: { columns: string[]; rows: string[][] }) {
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<{ col: number; dir: 1 | -1 } | null>(null);
  const needle = q.trim().toLowerCase();
  let list = needle ? rows.filter((r) => r.some((c) => c.toLowerCase().includes(needle))) : rows;
  if (sort) {
    const n = (s: string) => Number(s.replace(/[^\d.-]/g, ""));
    list = [...list].sort((a, b) => {
      const x = a[sort.col] ?? "", y = b[sort.col] ?? "";
      const nx = n(x), ny = n(y);
      return sort.dir * (x && y && !Number.isNaN(nx) && !Number.isNaN(ny) && /\d/.test(x) && /\d/.test(y) ? nx - ny : x.localeCompare(y));
    });
  }
  return (
    <div className="space-y-2">
      <label className="flex max-w-sm items-center gap-2 border border-line bg-black px-2">
        <Search size={13} className="text-label-3" aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" aria-label="Search the register" className="w-full bg-transparent py-1.5 font-mono text-sm outline-none" />
        <span className="num text-[11px] text-label-3">{list.length}/{rows.length}</span>
      </label>
      <div className="glass max-h-[75vh] overflow-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 bg-elevated">
            <tr className="border-b border-line">
              {columns.map((c, i) => (
                <th key={i} className="hud-label px-3 py-2 font-normal text-label-3">
                  <button onClick={() => setSort((s) => (s?.col === i ? (s.dir === 1 ? { col: i, dir: -1 } : null) : { col: i, dir: 1 }))} className="hover:text-live">
                    {/^Col \d+$/.test(c) ? "" : c}{sort?.col === i ? (sort.dir === 1 ? " ↑" : " ↓") : ""}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {list.map((r, j) => (
              <tr key={j} className="border-b border-separator align-top">
                {columns.map((_, i) => <td key={i} className="max-w-[26rem] whitespace-pre-line px-3 py-1.5 text-label-2">{linkify(r[i] ?? "")}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function linkify(s: string) {
  const m = s.match(/^https?:\/\/\S+$/);
  return m ? <a href={s} target="_blank" rel="noreferrer" className="break-all text-live hover:underline">{s.replace(/^https?:\/\//, "").slice(0, 48)}</a> : s;
}
