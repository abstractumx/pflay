import "server-only";
import { type Commit, isoOfEpoch, titleOfSubject } from "./git";
import type { Segment } from "./claude";
import type { Board, Budget, BudgetRow, BudgetStatus, Run } from "./types";

// Budget Development: what each work item cost to build in the window, at Claude API list prices (an estimate, not
// a bill). Work is tied to an item by its id: a subagent run by the AE-### in its task (a Claude Code built-in helper
// without one, by the item its parent session commits next: the helpers a session starts for its item); a segment of
// your own session, everything since that session's previous item commit, by the item commit that closes it. Work
// with none of these is not tied to an item. The total is every run and every session segment
// (the status bar's Cost), so the rows and the "not tied to an item" line add up to it.
//
// Commits and lines are the item's commits on the branch. An item is released by its newest commit there; it is
// live once that commit is pushed (on the upstream), else it waits for the owner's push.
//
// The forecast prices the board's estimated open work (an Estimate column, when the board has one) at the window's
// cost per hour of priced work, and paces it at the window's work per day, agents side by side included.

const DESCRIPTION_CHARS = 180;
const DAY_S = 86400;

function describe(text: string): string {
  const one = text.replace(/`/g, "").replace(/\s*\([^()]*\)/g, "").replace(/\s+/g, " ").split(/(?<=[.!?])\s/)[0].replace(/\.$/, "").trim();
  return one.length > DESCRIPTION_CHARS ? `${one.slice(0, DESCRIPTION_CHARS).replace(/\s\S*$/, "")}…` : one;
}

const spoken = (s: number) => {
  const m = Math.round(s / 60), h = Math.floor(m / 60), r = m % 60;
  if (!h && !r) return "under a minute";
  return [h ? `${h} hour${h === 1 ? "" : "s"}` : "", r ? `${r} minute${r === 1 ? "" : "s"}` : ""].filter(Boolean).join(" ");
};

interface Tally { runs: number; sessions: Set<string>; workS: number; costs: number[]; last: number }
const tally = (): Tally => ({ runs: 0, sessions: new Set(), workS: 0, costs: [], last: 0 });
const count = (t: Tally, work: number | null, cost: number | null, at: string | null) => {
  t.workS += work ?? 0;
  if (cost !== null) t.costs.push(cost);
  if (at) t.last = Math.max(t.last, Date.parse(at) / 1000);
};
const usd = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) * 100) / 100 : null);

export function buildBudget(x: { board: Board; headCommits: Commit[]; pushed: Set<string> | null; runs: Run[]; segments: Segment[]; windowDays: number }): Budget {
  const boardTitle = new Map(x.board.tables.flatMap((t) => t.rows.filter((r) => r.id).map((r) => [r.id!, r.cells[1] ?? ""] as const)));
  const items = new Map<string, Tally & { title: string; description: string; released: Commit | null; commits: number; added: number; deleted: number }>();
  const row = (id: string) => {
    let r = items.get(id);
    if (!r) items.set(id, (r = { ...tally(), title: "", description: "", released: null, commits: 0, added: 0, deleted: 0 }));
    return r;
  };
  const loose = tally();
  for (const c of x.headCommits) {
    if (!c.item) continue;
    const r = row(c.item);
    r.title ||= titleOfSubject(c.subject);
    r.commits += 1;
    r.added += c.added;
    r.deleted += c.deleted;
    r.last = Math.max(r.last, c.at);
    if (!r.released) {
      r.released = c;
      r.description = describe(boardTitle.get(c.item) || c.body || c.subject);
    }
  }
  const bySession = new Map<string, Segment[]>();
  for (const s of x.segments) {
    bySession.set(s.session, [...(bySession.get(s.session) ?? []), s]);
    const t = s.item ? row(s.item) : loose;
    t.sessions.add(s.session);
    count(t, s.workS, s.costUsd, s.endedAt);
  }
  for (const run of x.runs) {
    const start = run.startedAt ? Date.parse(run.startedAt) : null;
    // A built-in helper (Explore, Plan…) works for the item its session commits next; a defined agent is tied only by
    // the item id in its task, so an untagged review or health check never lands on the next item's bill.
    const viaSession = run.builtIn && start !== null ? (bySession.get(run.session) ?? []).find((s) => Date.parse(s.endedAt) >= start)?.item ?? null : null;
    const item = run.item ?? viaSession;
    const t = item ? row(item) : loose;
    if (item && run.item) items.get(item)!.title ||= run.task ?? "";
    t.runs += 1;
    count(t, run.elapsedS, run.costUsd, run.lastActivity);
  }
  const rows: BudgetRow[] = [...items.entries()].map(([id, t]) => {
    const status: BudgetStatus = !t.released ? "in_progress" : x.pushed?.has(t.released.sha) ? "live" : "awaiting_push";
    const r: BudgetRow = {
      id,
      title: t.title || boardTitle.get(id) || id,
      description: t.description || describe(boardTitle.get(id) ?? ""),
      status,
      releasedAt: t.released ? isoOfEpoch(t.released.at) : null,
      commits: t.commits,
      linesAdded: t.added,
      linesDeleted: t.deleted,
      runs: t.runs,
      sessions: t.sessions.size,
      workS: Math.round(t.workS * 10) / 10,
      costUsd: usd(t.costs),
      announcement: null,
    };
    if (t.released) {
      const said = [r.workS ? `Done in ${spoken(r.workS)}` : "", r.costUsd !== null ? `cost $${r.costUsd.toFixed(2)}` : "cost not measured"].filter(Boolean).join(", ");
      r.announcement = `${id} completed: ${r.description || r.title}. ${said[0].toUpperCase()}${said.slice(1)}.${status === "awaiting_push" ? " Live after the owner's push." : ""}`;
    }
    return { r, last: t.last };
  }).sort((a, b) => b.last - a.last).map(({ r }) => r);

  const runsUsd = x.runs.reduce((s, r) => s + (r.costUsd ?? 0), 0);
  const sessionsUsd = x.segments.reduce((s, g) => s + (g.costUsd ?? 0), 0);
  const work = [...x.runs.map((r) => [r.elapsedS ?? 0, r.costUsd] as const), ...x.segments.map((s) => [s.workS, s.costUsd] as const)];
  const pricedS = work.filter(([, c]) => c !== null).reduce((s, [w]) => s + w, 0);
  const perDay = work.reduce((s, [w]) => s + w, 0) / x.windowDays;
  const rate = pricedS ? (runsUsd + sessionsUsd) / (pricedS / 3600) : null;
  const estimateS = x.board.summary.estimateS;
  return {
    windowDays: x.windowDays,
    rows,
    unattributed: { runs: loose.runs, sessions: loose.sessions.size, workS: Math.round(loose.workS * 10) / 10, costUsd: usd(loose.costs) ?? 0 },
    runsUsd: Math.round(runsUsd * 100) / 100,
    sessionsUsd: Math.round(sessionsUsd * 100) / 100,
    totalUsd: Math.round((runsUsd + sessionsUsd) * 100) / 100,
    forecast: {
      estimateS,
      usdPerWorkHour: rate === null ? null : Math.round(rate * 100) / 100,
      expectedUsd: estimateS && rate !== null ? Math.round((estimateS / 3600) * rate * 100) / 100 : null,
      workSPerDay: Math.round(perDay * 10) / 10,
      calendarS: estimateS && perDay ? Math.round((estimateS / perDay) * DAY_S) : null,
    },
  };
}
