"use client";

import { useState } from "react";
import { Metric, MetricGrid, Muted, RichText, Section, TonePill, WithBoard } from "@/components/dev/parts";
import { useNow } from "@/components/hud";
import type { StatusEntry, Tone } from "@/lib/dev/types";

// SEC-07.5 Status log: PMO/status-log.md, one entry per implementation, newest first — what changed, how it was
// verified, the commit, the docs touched and what comes next. The pflay-pmo-update skill writes each entry in the
// same commit as the change.

const DAY = 86_400_000;
const stageTone = (s: string): Tone => (/done/i.test(s) ? "good" : /blocked/i.test(s) ? "error" : /review|progress/i.test(s) ? "warning" : "neutral");

function Entry({ e }: { e: StatusEntry }) {
  const commit = e.fields.find((f) => f.label === "Commit")?.text ?? "";
  const committed = !/not committed/i.test(commit);
  return (
    <article className="glass space-y-2 p-4">
      <header className="flex flex-wrap items-center gap-2">
        <time className="num text-[11px] text-label-3">{e.date}</time>
        <b className="num text-live">{e.id}</b>
        <h3 className="font-display text-base font-semibold uppercase tracking-[0.1em]">{e.title}</h3>
        <span className="ml-auto flex gap-1.5">
          {!committed && <TonePill tone="warning">not committed</TonePill>}
          <TonePill tone={stageTone(e.stage)}>{e.stage}</TonePill>
        </span>
      </header>
      <dl className="grid gap-x-4 gap-y-1.5 font-mono text-[11px] sm:grid-cols-[110px_1fr]">
        {e.fields.map((f) => (
          <div key={f.label} className="contents">
            <dt className="hud-label pt-0.5 text-label-3">{f.label}</dt>
            <dd className="text-label-2"><RichText text={f.text} /></dd>
          </div>
        ))}
      </dl>
    </article>
  );
}

export default function StatusLog() {
  const now = useNow()?.getTime() ?? 0;
  const [item, setItem] = useState("");
  return (
    <WithBoard>
      {(d) => {
        const log = d.log.filter((e) => !item || e.id === item);
        const last = d.log[0];
        const age = last && now ? Math.floor((now - Date.parse(`${last.date}T00:00:00Z`)) / DAY) : null;
        const notCommitted = d.log.filter((e) => /not committed/i.test(e.fields.find((f) => f.label === "Commit")?.text ?? "")).length;
        return (
          <Section code="07.5" title="Status log" eyebrow="PMO/status-log.md · newest first" subtitle="Every implementation's status update: what changed, how it was verified, its commit, the docs it touched and what comes next.">
            <MetricGrid cols={4}>
              <Metric label="Last update" value={last?.date ?? "—"} tone={age !== null && age > 14 ? "warning" : "good"} sub={age === null ? "no entry yet" : `${age} days ago · ${last.id} ${last.stage}`} help="The newest entry. Every implementation adds one (pflay-pmo-update)." />
              <Metric label="Entries" value={d.log.length} sub={`${new Set(d.log.map((e) => e.id)).size} items`} help="Entries in the log." />
              <Metric label="Not committed" value={notCommitted} tone={notCommitted ? "warning" : "good"} sub="entries whose change waited for the owner" help="Entries whose Commit line says the change was not committed when the entry was written." />
              <Metric label="Next on the board" value={d.board.tables.find((t) => t.key === "in_progress")?.rows[0]?.id ?? d.board.tables.find((t) => t.key === "next")?.rows[0]?.id ?? "—"}
                sub={(d.board.tables.find((t) => t.key === "in_progress")?.rows[0] ?? d.board.tables.find((t) => t.key === "next")?.rows[0])?.cells[1]?.replace(/`/g, "").slice(0, 60) ?? ""} help="The item in progress on the board, else the first in the agreed Next order." />
            </MetricGrid>
            <label className="flex items-center gap-2 font-mono text-[11px] text-label-3">
              Item
              <select value={item} onChange={(e) => setItem(e.target.value)} className="border border-line bg-black px-2 py-1 text-label">
                <option value="">All</option>
                {[...new Set(d.log.map((e) => e.id))].map((id) => <option key={id} value={id}>{id}</option>)}
              </select>
            </label>
            {log.length ? <div className="space-y-2">{log.map((e) => <Entry key={`${e.date}-${e.id}-${e.stage}`} e={e} />)}</div> : <Muted>No status entry yet.</Muted>}
          </Section>
        );
      }}
    </WithBoard>
  );
}
