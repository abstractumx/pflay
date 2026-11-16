"use client";

import { Fragment, useState } from "react";
import { X } from "lucide-react";
import { useNow } from "@/components/hud";
import { agentLabel, fmtAgo, fmtClock, fmtCount, fmtPct, fmtSpan, fmtUsd, fmtWhen } from "@/lib/dev/format";
import type { Agent, AgentWork, Devops, Run, Side, Tone } from "@/lib/dev/types";
import { Table, TonePill } from "./parts";

// The DevOps process, live: every agent as a player in its stage. A spawned player shows its task with a running
// clock and the effort so far; every player shows its record over the window. Players that did not run fold into
// chips. Click a stage to focus it, a player to open its detail with its status update.

type Work = Record<string, AgentWork>;
const SORTS: Record<string, { label: string; key: (w: AgentWork) => number }> = {
  activity: { label: "Activity", key: (w) => Date.parse(w.lastActivity ?? "") || 0 },
  done: { label: "Done", key: (w) => w.stats.finished },
  success: { label: "Success", key: (w) => w.stats.successRate ?? -1 },
  time: { label: "Median time", key: (w) => w.stats.medianS ?? -1 },
  cost: { label: "Cost", key: (w) => w.stats.costUsd ?? -1 },
};
const lamp = (w: AgentWork) => (w.state === "RUNNING" ? "var(--watch)" : w.lastState === "STALLED" ? "var(--critical)" : w.stats.runs ? "var(--on-time)" : "var(--label-3)");
const runTone = (r: Run): Tone => (r.state === "FINISHED" ? "good" : r.state === "RUNNING" ? "warning" : "error");

function TaskBars({ history }: { history: Run[] }) {
  const rows = [...history].reverse();
  const longest = Math.max(1, ...rows.map((r) => r.elapsedS ?? 0));
  return (
    <span aria-hidden className="ml-auto flex h-5 items-end gap-[2px]">
      {rows.map((r) => (
        <i key={r.id} title={`${r.task ?? "task"} · ${fmtSpan(r.elapsedS)} · ${fmtUsd(r.costUsd)}`} className="w-1"
          style={{ height: `${Math.max(14, (100 * Math.log1p(r.elapsedS ?? 0)) / Math.log1p(longest))}%`, background: r.state === "FINISHED" ? "var(--on-time)" : r.state === "RUNNING" ? "var(--watch)" : "var(--critical)" }} />
      ))}
    </span>
  );
}

function PlayerCard({ a, w, now, selected, onOpen }: { a: Agent; w: AgentWork; now: number; selected: boolean; onOpen: () => void }) {
  const run = w.running[0];
  const s = w.stats;
  return (
    <button type="button" onClick={onOpen} aria-pressed={selected}
      className={`glass flex min-w-0 flex-col gap-1.5 p-2.5 text-left transition-colors hover:bg-white/[0.03] ${selected ? "live" : ""}`}>
      <span className="flex items-center gap-2">
        <i aria-hidden className="size-2 shrink-0" style={{ background: lamp(w) }} />
        <strong className="truncate font-mono text-[11px] text-label" title={a.summary}>{agentLabel(a.name)}</strong>
        <small className="ml-auto shrink-0 font-mono text-[9px] uppercase text-label-3">{a.model.replace(/^claude-/, "")}</small>
      </span>
      {run ? (
        <span className="space-y-0.5 font-mono text-[10px]">
          <span className="flex gap-1.5"><b className="text-watch">SPAWNED</b><span className="truncate text-label-2">{run.task}</span></span>
          <span className="num block text-watch">⏱ {fmtClock(run.startedAt && now ? (now - Date.parse(run.startedAt)) / 1000 : null)}</span>
          <small className="block text-label-3">{run.turns} turns · {fmtCount(run.tokens.output)} tok · {run.tools.edits} edits · {fmtUsd(run.costUsd)}</small>
        </span>
      ) : (
        <span className="flex gap-1.5 font-mono text-[10px]">
          <b className={w.lastState === "STALLED" ? "text-critical" : "text-label-2"}>{w.lastState === "STALLED" ? "STALLED" : "READY"}</b>
          <span className="truncate text-label-3">{w.history[0]?.task ?? "—"}</span>
          <small className="ml-auto shrink-0 text-label-3">{now ? fmtAgo(w.lastActivity, now) : ""}</small>
        </span>
      )}
      <span className="flex flex-wrap items-end gap-x-2 gap-y-0.5 font-mono text-[10px] text-label-2">
        <span title="Tasks finished and stalled in the window, and the share that finished">{s.finished}✓ {s.stalled}✗ {fmtPct(s.successRate)}</span>
        <span title="Median elapsed time per finished task">med {fmtSpan(s.medianS)}</span>
        <span title="Output tokens in the window">{fmtCount(s.tokensOut)} tok</span>
        <span title="Estimated at Claude API list prices; not a bill">{fmtUsd(s.costUsd)}</span>
        {s.commits > 0 && <span title={`${s.commits} commits in its own runs`}>+{fmtCount(s.linesAdded)}/−{fmtCount(s.linesDeleted)}</span>}
        <TaskBars history={w.history} />
      </span>
    </button>
  );
}

export function AgentDetail({ a, w, now, onClose }: { a: Agent; w: AgentWork; now: number; onClose: () => void }) {
  return (
    <div className="glass live basis-full space-y-3 p-4" id={`agent-${a.name}`}>
      <header className="flex flex-wrap items-center gap-2">
        <i aria-hidden className="size-2" style={{ background: lamp(w) }} />
        <h3 className="font-display text-lg font-semibold uppercase tracking-[0.12em]">{agentLabel(a.name)}</h3>
        <TonePill tone={w.state === "RUNNING" ? "warning" : w.lastState === "STALLED" ? "error" : "neutral"}>{w.state === "RUNNING" ? "running" : w.lastState === "STALLED" ? "stalled" : "idle"}</TonePill>
        <span className="font-mono text-[10px] text-label-3">{a.teamLabel} · {a.title} · {a.model} · memory {a.memory ?? "off"} · {a.source}</span>
        <button type="button" onClick={onClose} aria-label="Close agent detail" className="ml-auto p-1 text-label-3 hover:text-label"><X size={14} /></button>
      </header>
      <p className="font-mono text-[11px] text-label-2">{a.summary}</p>
      <div>
        <p className="hud-label mb-1 text-label-3">Status update</p>
        <pre className="whitespace-pre-wrap border-l-2 border-live/60 bg-inset px-3 py-2 font-mono text-[11px] leading-relaxed text-label">{w.statusUpdate}</pre>
      </div>
      {w.running.map((r) => (
        <p key={r.id} className="font-mono text-[11px] text-watch">⏱ {fmtClock(r.startedAt && now ? (now - Date.parse(r.startedAt)) / 1000 : null)} · {r.task} · {r.turns} turns · {fmtUsd(r.costUsd)}</p>
      ))}
      {w.history.length > 0 && (
        <Table head={["Task", "State", "Started", "Elapsed", "Turns", "Out tok", "Edits", "Cmds", "Cost", "Code"]}>
          {w.history.map((r) => (
            <tr key={r.id}>
              <td className="max-w-[280px] text-label">{r.task ?? "—"}{r.item && <span className="ml-1 text-live">{r.item}</span>}</td>
              <td><TonePill tone={runTone(r)}>{r.state.toLowerCase()}</TonePill></td>
              <td className="num whitespace-nowrap text-label-3">{now ? fmtWhen(r.startedAt, now) : "—"}</td>
              <td className="num">{fmtSpan(r.elapsedS)}</td>
              <td className="num">{r.turns}</td>
              <td className="num">{fmtCount(r.tokens.output)}</td>
              <td className="num">{r.tools.edits}</td>
              <td className="num">{r.tools.commands}</td>
              <td className="num">{fmtUsd(r.costUsd)}</td>
              <td className="num">{r.output.commits ? `+${r.output.added}/−${r.output.deleted}` : "—"}</td>
            </tr>
          ))}
        </Table>
      )}
      {w.openItems.length > 0 && (
        <div>
          <p className="hud-label mb-1 text-label-3">Owns on the PMO board</p>
          <ul className="space-y-0.5 font-mono text-[11px] text-label-2">
            {w.openItems.map((i) => <li key={`${i.table}-${i.id}`}><b className="text-label">{i.id}</b> · {i.table} · {i.text.replace(/`/g, "")}</li>)}
          </ul>
        </div>
      )}
    </div>
  );
}

export default function DevOpsBoard({ devops, agents, work, selected, onSelect }: { devops: Devops; agents: Agent[]; work: Work; selected: string | null; onSelect: (n: string | null) => void }) {
  const now = useNow()?.getTime() ?? 0;
  const [focus, setFocus] = useState<string | null>(null);
  const [sort, setSort] = useState("activity");
  const [spawnedOnly, setSpawnedOnly] = useState(false);
  const byName = new Map(agents.map((a) => [a.name, a]));
  const sides = (Object.keys(devops.sides) as Side[]).map((side) => ({ side, label: devops.sides[side], stages: devops.stages.filter((s) => s.side === side && (!focus || s.id === focus)) }));
  return (
    <div className="min-w-0 space-y-3">
      <nav aria-label="DevOps stages" className="flex flex-wrap items-center gap-1">
        {devops.stages.map((s, i) => (
          <button key={s.id} type="button" onClick={() => setFocus(focus === s.id ? null : s.id)} title={`${s.source} · click to focus`}
            className={`hud-label flex items-center gap-1.5 border px-2 py-1 text-[10px]! ${focus === s.id ? "border-live text-label" : "border-line text-label-2 hover:text-label"} ${s.side === "ops" ? "border-dashed" : ""}`}>
            <small className="text-label-3">{String(i + 1).padStart(2, "0")}</small>{s.label}
            <b className={s.spawned ? "text-watch" : "text-label-3"}>{s.spawned}/{s.agents.length}</b>
          </button>
        ))}
        <span className="hud-label ml-1 text-label-3" title="Business findings and reviews come back to the board as items">↺ findings → board</span>
      </nav>
      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-label-3">
        <span className="hud-label">Sort players</span>
        {Object.entries(SORTS).map(([k, { label }]) => (
          <button key={k} type="button" onClick={() => setSort(k)} aria-pressed={sort === k} className={`border px-1.5 py-0.5 ${sort === k ? "border-live text-label" : "border-line hover:text-label"}`}>{label}</button>
        ))}
        <label className="ml-2 flex items-center gap-1"><input type="checkbox" checked={spawnedOnly} onChange={(e) => setSpawnedOnly(e.target.checked)} /> Spawned only</label>
        {focus && <button type="button" onClick={() => setFocus(null)} className="border border-line px-1.5 py-0.5 hover:text-label">Show all stages</button>}
      </div>
      {sides.map(({ side, label, stages }) => {
        const groups = stages.map((s) => {
          const ordered = [...s.agents].sort((a, b) => SORTS[sort].key(work[b]) - SORTS[sort].key(work[a]));
          const running = (n: string) => work[n].state === "RUNNING";
          return { s, active: ordered.filter((n) => running(n) || (!spawnedOnly && work[n].stats.runs)), quiet: spawnedOnly ? [] : ordered.filter((n) => !work[n].stats.runs && !running(n)) };
        }).filter((g) => g.active.length || g.quiet.length);
        if (!groups.length) return null;
        return (
          <section key={side} className="space-y-2">
            <p className="hud-label text-label-2">{side.toUpperCase()} <span className="text-label-3">· {label}</span></p>
            <div className="flex flex-wrap gap-2">
              {groups.map(({ s, active, quiet }) => (
                <Fragment key={s.id}>
                  <div className="min-w-0 space-y-1.5 border border-line p-2" style={{ flex: `${Math.max(1, active.length)} 1 ${Math.min(Math.max(1, active.length), 3) * 230}px` }}>
                    <div className="hud-label flex flex-wrap items-center gap-2 text-[10px]!">
                      <b className="text-label">{s.label}</b>
                      <span className="text-label-3">{s.spawned}/{s.agents.length} spawned</span>
                      <code className="normal-case tracking-normal text-label-3">{s.source}</code>
                    </div>
                    {active.length > 0 && (
                      <div className="grid gap-1.5" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(220px, 1fr))" }}>
                        {active.map((n) => <PlayerCard key={n} a={byName.get(n)!} w={work[n]} now={now} selected={n === selected} onOpen={() => onSelect(n === selected ? null : n)} />)}
                      </div>
                    )}
                    {quiet.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                        <span className="text-label-3">Not spawned in the window</span>
                        {quiet.map((n) => (
                          <button key={n} type="button" title={byName.get(n)?.summary} onClick={() => onSelect(n === selected ? null : n)} aria-pressed={n === selected}
                            className={`border px-1.5 py-0.5 ${n === selected ? "border-live text-label" : "border-line text-label-2 hover:text-label"}`}>{agentLabel(n)}</button>
                        ))}
                      </div>
                    )}
                  </div>
                  {selected && s.agents.includes(selected) && byName.get(selected) && <AgentDetail a={byName.get(selected)!} w={work[selected]} now={now} onClose={() => onSelect(null)} />}
                </Fragment>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
