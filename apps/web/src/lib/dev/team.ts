import "server-only";
import type { Commit } from "./git";
import type { SessionInfo } from "./claude";
import { DEVOPS_STAGES } from "./roster";
import type { Agent, AgentStats, AgentWork, Board, Devops, OwnedItem, Run, Sphere, SphereLink, SphereNode } from "./types";

// The team at work: each agent's runs, 30-day performance, the board items it still owns and its status update; the
// DevOps stages with their players; the Agent Sphere (who sent work to whom). Read only.

export const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return Math.round((s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) * 10) / 10;
};
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const COMMIT_GRACE_S = 120;
const RECENT_RUNS = 5;
const HISTORY = 12;

// A run's code output is the item commits made between its start and end (plus a short grace for the final
// commit), credited only to an agent that edits code, so a reviewer beside a developer gets none of its commits.
export function withOutput(runs: Run[], commits: Commit[], codeEditors: Set<string>): Run[] {
  return runs.map((run) => {
    if (!run.item || !run.startedAt || !run.endedAt || !codeEditors.has(run.agent)) return run;
    const start = Date.parse(run.startedAt) / 1000, end = Date.parse(run.endedAt) / 1000 + COMMIT_GRACE_S;
    const own = commits.filter((c) => c.item === run.item && c.at >= start && c.at <= end);
    return { ...run, output: { commits: own.length, added: sum(own.map((c) => c.added)), deleted: sum(own.map((c) => c.deleted)) } };
  });
}

export function agentStats(runs: Run[]): AgentStats {
  const finished = runs.filter((r) => r.state === "FINISHED");
  const stalled = runs.filter((r) => r.state === "STALLED");
  const ended = finished.length + stalled.length;
  const costs = runs.map((r) => r.costUsd).filter((c): c is number => c !== null);
  return {
    runs: runs.length,
    finished: finished.length,
    stalled: stalled.length,
    successRate: ended ? Math.round((finished.length / ended) * 1000) / 1000 : null,
    medianS: median(finished.map((r) => r.elapsedS).filter((s): s is number => s !== null)),
    tokensOut: sum(runs.map((r) => r.tokens.output)),
    edits: sum(runs.map((r) => r.tools.edits)),
    commands: sum(runs.map((r) => r.tools.commands)),
    reads: sum(runs.map((r) => r.tools.reads)),
    costUsd: costs.length ? Math.round(sum(costs) * 100) / 100 : null,
    commits: sum(runs.map((r) => r.output.commits)),
    linesAdded: sum(runs.map((r) => r.output.added)),
    linesDeleted: sum(runs.map((r) => r.output.deleted)),
  };
}

// Open board rows that name the agent (the Owner column holds `pflay-backend`, `pflay-web`…).
export function ownedItems(board: Board): Map<string, OwnedItem[]> {
  const owned = new Map<string, OwnedItem[]>();
  for (const table of board.tables) {
    if (table.key === "done") continue;
    for (const row of table.rows) {
      for (const name of new Set(row.cells.join(" ").match(/\b(?:pflay|biz)-[a-z]+\b/g) ?? [])) {
        owned.set(name, [...(owned.get(name) ?? []), { id: row.id ?? "—", table: table.title, text: row.cells[1] ?? "" }]);
      }
    }
  }
  return owned;
}

const span = (s: number | null) => {
  if (s === null) return "n/a";
  const m = Math.round(s / 60);
  return m >= 60 ? `${Math.floor(m / 60)}h${String(m % 60).padStart(2, "0")}m` : `${m}m`;
};
const when = (iso: string) => `${iso.slice(5, 10)} ${iso.slice(11, 16)} UTC`;
const runLine = (r: Run) => `"${r.task ?? "untitled task"}"${r.worktree ? ` in ${r.worktree}` : ""} (${when(r.lastActivity)})`;
const clip = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n).trimEnd()}…` : s).replace(/`/g, "");

// The status update for one agent, from the data on the page only (never model-generated).
function statusUpdate(name: string, w: Omit<AgentWork, "statusUpdate">, windowDays: number): string {
  const lines = [w.running.length ? `${name} is working on ${w.running.length} task(s) now: ${w.running.map(runLine).join("; ")}.` : `${name} is not running right now.`];
  lines.push(w.finished.length
    ? `Delivered in the last ${windowDays} days: ${w.finishedCount} task(s). Latest: ${w.finished.slice(0, 3).map(runLine).join("; ")}.`
    : `Delivered in the last ${windowDays} days: nothing.`);
  if (w.stalled.length) lines.push(`Stopped before finishing: ${w.stalled.length} run(s), latest ${runLine(w.stalled[0])}.`);
  lines.push(w.openItems.length
    ? `Not done yet, on the PMO board: ${w.openItems.length} item(s): ${w.openItems.slice(0, 3).map((i) => `${i.table} ${i.id}: ${clip(i.text)}`).join("; ")}${w.openItems.length > 3 ? ` (+${w.openItems.length - 3} more)` : ""}.`
    : "Not done yet, on the PMO board: no open item names it as owner.");
  const s = w.stats;
  lines.push(s.runs
    ? `${windowDays}-day performance: ${s.finished} done, ${s.stalled} stalled (${s.successRate === null ? "none ended yet" : `${Math.round(s.successRate * 100)}% success`}), median ${span(s.medianS)} per task, ${s.tokensOut.toLocaleString("en-US")} output tokens, ${s.edits} edits, ${s.commands} commands${s.costUsd !== null ? `, est. $${s.costUsd.toFixed(2)} at API list prices` : ""}${s.commits ? `, +${s.linesAdded}/-${s.linesDeleted} lines in ${s.commits} commits` : ""}.`
    : `${windowDays}-day performance: no runs.`);
  return lines.join("\n");
}

export function agentWork(name: string, runs: Run[], open: OwnedItem[], windowDays: number): AgentWork {
  const mine = runs.filter((r) => r.agent === name);
  const finished = mine.filter((r) => r.state === "FINISHED");
  const w = {
    state: mine.some((r) => r.state === "RUNNING") ? ("RUNNING" as const) : ("IDLE" as const),
    running: mine.filter((r) => r.state === "RUNNING"),
    stalled: mine.filter((r) => r.state === "STALLED"),
    finished: finished.slice(0, RECENT_RUNS),
    finishedCount: finished.length,
    lastActivity: mine[0]?.lastActivity ?? null,
    lastState: mine[0]?.state ?? null,
    openItems: open,
    stats: agentStats(mine),
    history: mine.slice(0, HISTORY),
  };
  return { ...w, statusUpdate: statusUpdate(name, w, windowDays) };
}

export function buildDevops(agents: Agent[], work: Record<string, AgentWork>, runs: Run[]): Devops {
  const finished = runs.filter((r) => r.state === "FINISHED");
  const ended = finished.length + runs.filter((r) => r.state === "STALLED").length;
  return {
    sides: { dev: "Development · engineering", ops: "Operations · Business machine" },
    stages: DEVOPS_STAGES.map((s) => {
      const names = agents.filter((a) => a.stage === s.id).map((a) => a.name);
      return { ...s, agents: names, spawned: names.filter((n) => work[n]?.state === "RUNNING").length };
    }).filter((s) => s.agents.length),
    totals: {
      agents: agents.length,
      spawned: agents.filter((a) => work[a.name]?.state === "RUNNING").length,
      finished: finished.length,
      successRate: ended ? Math.round((finished.length / ended) * 1000) / 1000 : null,
      medianS: median(finished.map((r) => r.elapsedS).filter((s): s is number => s !== null)),
      // Every run's elapsed time, running and stalled ones included: the time the agents worked.
      agentTimeS: Math.round(sum(runs.map((r) => r.elapsedS ?? 0))),
      linesAdded: sum(runs.map((r) => r.output.added)),
      linesDeleted: sum(runs.map((r) => r.output.deleted)),
      commits: sum(runs.map((r) => r.output.commits)),
    },
  };
}

// The hand-offs the agents are told to make (CLAUDE.md, agents/CHARTER.md, ADR 0010). Agents never call each other:
// a hand-off is text you (or biz-coordinator) pass on, so these are routes, not runs.
const ENGINEERS = ["pflay-web", "pflay-backend", "pflay-ios"];
const DECLARED: { from: string[]; to: string[] | "biz"; how: string }[] = [
  { from: ENGINEERS, to: ["pflay-reviewer"], how: "review before commit (pflay-guardrails)" },
  { from: ENGINEERS, to: ["pflay-docs"], how: "docs in the same change (pflay-docs-sync)" },
  { from: [...ENGINEERS, "pflay-docs"], to: ["pflay-pmo"], how: "close-out: board, status log, commit (pflay-pmo-update)" },
  { from: ["biz-coordinator"], to: "biz", how: "routes the work to the function agent (ops-handoff)" },
];
export const YOU = "you";

// Nodes: you, then every agent banded down the DevOps loop (business agents only once they ran). Links: `dispatch`
// (who started each run: the session's `claude --agent`, else you), `item` (on one work item, the agent that took
// over from the one before) and `declared` (the routes above, where no real link exists on the pair).
export function buildSphere(agents: Agent[], runs: Run[], sessions: SessionInfo[], windowDays: number): Sphere {
  const nodes = new Map<string, SphereNode>();
  const node = (id: string, label: string, team: string, band: string) => ({ id, label, team, band, runs: 0, running: 0, sent: 0, lastTask: null, lastAt: null });
  nodes.set(YOU, node(YOU, "You", "YOU", "you"));
  for (const a of agents) nodes.set(a.name, node(a.name, a.name, a.teamLabel, a.stage));
  const dispatcher = new Map(sessions.map((s) => [s.id, s.agent]));
  const links = new Map<string, SphereLink>();
  const count = (from: string, to: string, kind: SphereLink["kind"], run: Run) => {
    const key = `${from}>${to}>${kind}`;
    const l = links.get(key) ?? { from, to, kind, runs: 0, running: 0, lastAt: null, how: null };
    l.runs += 1;
    l.running += run.state === "RUNNING" ? 1 : 0;
    l.lastAt = !l.lastAt || run.lastActivity > l.lastAt ? run.lastActivity : l.lastAt;
    links.set(key, l);
  };
  const byItem = new Map<string, Run[]>();
  for (const run of runs) {
    const n = nodes.get(run.agent) ?? nodes.set(run.agent, node(run.agent, run.agent, "Built-in", run.agent === "Plan" ? "plan" : "helpers")).get(run.agent)!;
    n.runs += 1;
    n.running += run.state === "RUNNING" ? 1 : 0;
    if (!n.lastAt || run.lastActivity >= n.lastAt) { n.lastAt = run.lastActivity; n.lastTask = run.task; }
    const sender = dispatcher.get(run.session) ?? YOU;
    if (sender !== run.agent) {
      const s = nodes.get(sender) ?? nodes.set(sender, node(sender, sender, "Built-in", "helpers")).get(sender)!;
      s.sent += 1;
      count(sender, run.agent, "dispatch", run);
    }
    if (run.item) byItem.set(run.item, [...(byItem.get(run.item) ?? []), run]);
  }
  for (const list of byItem.values()) {
    const ordered = [...list].sort((a, b) => (a.startedAt ?? a.lastActivity).localeCompare(b.startedAt ?? b.lastActivity));
    for (let i = 1; i < ordered.length; i += 1) if (ordered[i - 1].agent !== ordered[i].agent) count(ordered[i - 1].agent, ordered[i].agent, "item", ordered[i]);
  }
  const shown = new Map([...nodes].filter(([, n]) => n.band === "you" || DEVOPS_STAGES.find((s) => s.id === n.band)?.side === "dev" || n.runs || n.sent));
  for (const d of DECLARED) {
    const targets = d.to === "biz" ? [...shown.keys()].filter((k) => k.startsWith("biz-") && k !== "biz-coordinator") : d.to;
    for (const from of d.from.filter((f) => shown.has(f))) {
      for (const to of targets.filter((t) => shown.has(t) && t !== from)) {
        const real = [...links.values()].filter((l) => l.from === from && l.to === to);
        for (const l of real) l.how ??= d.how;
        if (!real.length) links.set(`${from}>${to}>declared`, { from, to, kind: "declared", runs: 0, running: 0, lastAt: null, how: d.how });
      }
    }
  }
  const bands = [{ id: "you", label: "You" }, ...DEVOPS_STAGES.map((s) => ({ id: s.id, label: s.label }))].filter((b) => [...shown.values()].some((n) => n.band === b.id));
  const order = new Map(bands.map((b, i) => [b.id, i]));
  return {
    windowDays,
    bands,
    nodes: [...shown.values()].sort((a, b) => (order.get(a.band) ?? 99) - (order.get(b.band) ?? 99) || b.runs + b.sent - (a.runs + a.sent) || a.id.localeCompare(b.id)),
    links: [...links.values()].filter((l) => shown.has(l.from) && shown.has(l.to)).sort((a, b) => b.runs - a.runs || a.kind.localeCompare(b.kind) || a.from.localeCompare(b.from)),
  };
}
