import "server-only";
import { type Commit, isoOfEpoch, titleOfSubject } from "./git";
import type { Segment, SessionInfo } from "./claude";
import { median } from "./team";
import type { Agent, AgentWork, Board, Calendar, CalendarEvent, DevDay, DevEvent, FunnelStage, Parcel, Phase, Pipeline, Quarter, Run, StageId, StatusEntry, WheelAgent, Worktree } from "./types";

// The development funnel: every work item (AE-###) as a parcel on the DevOps loop the agents work around.
//
// Dev loop: PLAN (Next and Blocked items wait on the board), CODE (In progress on the board, a developer agent runs
// on it or its worktree has uncommitted changes), TEST (a QA agent runs on it), REVIEW (Review on the board, or a
// reviewer runs on it). Ops loop: RELEASE (a worktree branch with commits main lacks: ready to merge), SHIP
// (committed on main, waiting for the owner's push: pushing is the owner's call), OPERATE (pushed: on GitHub, where
// CI runs), MONITOR (agents only: the helpers that read and check), then COACH on the way back to PLAN (agents'
// memory notes, the lessons carried to the next cycle). Your interactive sessions sit where the loops cross.
//
// Each parcel carries its phases: CODE, TEST and REVIEW span its agent runs there (and your session segments that
// end in its commit count as CODE; a board In progress item starts CODE on its Since date), RELEASE runs from its
// last work to its commit, SHIP from the commit to the push that carried it, OPERATE from that push. A stage's
// median is over the items that left it; the lead time is an item's first work to its commit.

export const STAGES: { id: StageId; label: string; loop: "dev" | "ops" }[] = [
  { id: "plan", label: "Plan", loop: "dev" }, { id: "code", label: "Code", loop: "dev" }, { id: "test", label: "Test", loop: "dev" },
  { id: "review", label: "Review", loop: "dev" }, { id: "release", label: "Release", loop: "ops" }, { id: "ship", label: "Ship", loop: "ops" },
  { id: "operate", label: "Operate", loop: "ops" }, { id: "monitor", label: "Monitor", loop: "ops" }, { id: "coach", label: "Coach", loop: "ops" },
];
// Where each agent works on the loop; everyone else on the development side reads and checks (Monitor).
const STATION: Record<string, StageId> = {
  "pflay-pmo": "plan", Plan: "plan",
  "pflay-web": "code", "pflay-backend": "code", "pflay-ios": "code", "pflay-docs": "code",
  "frontend-agent": "code", "backend-agent": "code", "doc-author-agent": "code", "test-agent": "code", "calibration-analyst": "code",
  "qa-agent": "test", "test-engineer": "test",
  "pflay-reviewer": "review", "code-reviewer": "review", "security-agent": "review", "security-auditor": "review", "functional-analyst-agent": "review",
};
export const stationOf = (name: string): StageId => STATION[name] ?? "monitor";
const RUN_STAGES: StageId[] = ["code", "test", "review"];
const TIMED: StageId[] = ["code", "test", "review", "release", "ship"];
const TITLE_CHARS = 64;
const EVENTS_SHOWN = 18;

const ts = (iso: string) => Date.parse(iso) / 1000;
const iso = (s: number | null) => (s === null ? null : isoOfEpoch(s));
const dayIso = (s: number) => isoOfEpoch(s).slice(0, 10);

export interface FunnelInput {
  agents: Agent[];
  work: Record<string, AgentWork>;
  runs: Run[];
  segments: Segment[];
  sessions: SessionInfo[];
  board: Board;
  log: StatusEntry[];
  // Commits on the branch (HEAD) in the window, newest first; `pushed` holds the upstream's shas.
  headCommits: Commit[];
  pushed: Set<string> | null;
  // The branch's upstream (e.g. origin/master), or null when it has none.
  upstream: string | null;
  pushes: { at: number; sha: string }[];
  worktrees: Worktree[];
  windowDays: number;
  nowS: number;
}

// Item → board row title (its Item column), so a parcel reads as the board does.
const boardTitles = (board: Board) => new Map(board.tables.flatMap((t) => t.rows.filter((r) => r.id).map((r) => [r.id!, r.cells[1] ?? ""] as const)));
const plain = (s: string) => s.replace(/`/g, "").slice(0, TITLE_CHARS);

export function buildPipeline(x: FunnelInput): Pipeline {
  const titles = boardTitles(x.board);
  const parcels = new Map<string, Parcel>();
  const parcel = (id: string, fallback: string) => {
    let p = parcels.get(id);
    if (!p) {
      p = { id, title: plain(titles.get(id) || fallback), stage: "plan", agents: [], worktree: null, lastActivity: null, detail: "", phases: [], enteredAt: null, blocked: false };
      parcels.set(id, p);
    }
    return p;
  };
  // Newest commit per item on the branch, and the push that carried it.
  const finalCommit = new Map<string, Commit>();
  for (const c of x.headCommits) if (c.item && !finalCommit.has(c.item)) finalCommit.set(c.item, c);
  const pushOf = (c: Commit) => (x.pushed?.has(c.sha) ? x.pushes.filter((p) => p.at >= c.at).sort((a, b) => a.at - b.at)[0]?.at ?? null : null);
  for (const [item, c] of finalCommit) {
    const live = x.pushed?.has(c.sha) ?? false;
    Object.assign(parcel(item, titleOfSubject(c.subject)), {
      stage: live ? "operate" : "ship",
      lastActivity: isoOfEpoch(c.at),
      detail: live ? `pushed to GitHub · ${c.sha.slice(0, 7)}` : `committed on main · ${c.sha.slice(0, 7)} · waits for the owner's push`,
    });
  }
  // The board's open tables say where an item stands; they win over an earlier commit of the same item.
  const sinceCol = (cols: string[]) => cols.findIndex((c) => /^since$/i.test(c));
  const boardStart = new Map<string, number>();
  for (const t of x.board.tables) {
    const stage: StageId | null = t.key === "in_progress" ? "code" : t.key === "review" ? "review" : t.key === "next" || t.key === "blocked" ? "plan" : null;
    if (!stage) continue;
    const sc = sinceCol(t.columns);
    for (const row of t.rows) {
      if (!row.id) continue;
      const p = parcel(row.id, row.cells[1] ?? "");
      const since = sc >= 0 ? row.cells[sc] : "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(since)) boardStart.set(row.id, ts(`${since}T00:00:00Z`));
      const last = t.columns.findIndex((c) => /last update/i.test(c));
      Object.assign(p, {
        stage,
        blocked: t.key === "blocked",
        lastActivity: boardStart.has(row.id) ? isoOfEpoch(boardStart.get(row.id)!) : p.lastActivity,
        detail: t.key === "blocked" ? `blocked: ${row.cells.slice(2).join(" · ")}` : t.key === "next" ? `next on the board${row.cells[4] && row.cells[4] !== "—" ? ` · after ${row.cells[4]}` : ""}` : last >= 0 ? plain(row.cells[last] ?? "") : `${t.title} on the board`,
      });
    }
  }
  for (const w of x.worktrees) {
    if (!w.item || w.state === "IDLE") continue;
    Object.assign(parcel(w.item, w.branch), {
      stage: w.state === "WORKING" ? "code" : "release",
      worktree: w.name,
      lastActivity: w.lastActivity,
      detail: w.state === "WORKING" ? `${w.changedFiles} files changing in ${w.name}` : `${w.commitsUnmerged} commits ready to merge`,
    });
  }
  // Oldest first, so the newest running run on an item sets its stage.
  for (const run of [...x.runs].reverse().filter((r) => r.state === "RUNNING" && r.item)) {
    const p = parcel(run.item!, run.task ?? run.item!);
    if (!p.agents.includes(run.agent)) p.agents.push(run.agent);
    const st = stationOf(run.agent);
    if (RUN_STAGES.includes(st)) Object.assign(p, { stage: st, lastActivity: run.lastActivity, detail: `${run.agent}: ${run.task}` });
  }

  // Work spans per item and run stage.
  const spans = new Map<string, Partial<Record<StageId, [number, number]>>>();
  const add = (item: string, stage: StageId, a: string | null, b: string | null) => {
    if (!a || !b) return;
    const m = spans.get(item) ?? {};
    const cur = m[stage];
    m[stage] = cur ? [Math.min(cur[0], ts(a)), Math.max(cur[1], ts(b))] : [ts(a), ts(b)];
    spans.set(item, m);
  };
  for (const s of x.segments) if (s.item) add(s.item, "code", s.startedAt, s.endedAt);
  for (const r of x.runs) if (r.item && RUN_STAGES.includes(stationOf(r.agent))) add(r.item, stationOf(r.agent), r.startedAt, r.endedAt ?? r.lastActivity);

  const spent = new Map<StageId, number[]>();
  const lead: number[] = [];
  const list = [...parcels.values()];
  for (const p of list) {
    const ph: Partial<Record<StageId, [number, number | null]>> = { ...spans.get(p.id) };
    const moved = p.lastActivity ? ts(p.lastActivity) : null;
    if (RUN_STAGES.includes(p.stage)) {
      // The board's Since column holds a date only: a run's start on that same day is the precise time, an earlier
      // board date is real history the runs do not cover.
      const run = ph[p.stage]?.[0], board = boardStart.get(p.id);
      const start = run !== undefined && board !== undefined ? (dayIso(run) === dayIso(board) ? run : Math.min(run, board)) : run ?? board ?? moved;
      if (start !== null && start !== undefined) ph[p.stage] = [start, null];
    } else if (p.stage === "release" && moved !== null) {
      ph.release = [moved, null];
    } else if (p.stage === "ship" || p.stage === "operate") {
      const c = finalCommit.get(p.id)!;
      const ends = Object.values(ph).map((v) => v?.[1]).filter((e): e is number => e !== null && e !== undefined && e <= c.at);
      if (ends.length) ph.release = [Math.max(...ends), c.at];
      const pushedAt = pushOf(c);
      if (p.stage === "ship") ph.ship = [c.at, null];
      else if (pushedAt !== null) { ph.ship = [c.at, pushedAt]; ph.operate = [pushedAt, null]; }
      else ph.operate = [c.at, null];
      const starts = RUN_STAGES.map((s) => ph[s]?.[0]).filter((v): v is number => v !== undefined);
      if (starts.length) lead.push(c.at - Math.min(...starts));
    }
    p.phases = STAGES.filter((s) => ph[s.id]).map((s): Phase => ({ stage: s.id, start: iso(ph[s.id]![0])!, end: iso(ph[s.id]![1]) }));
    p.enteredAt = p.phases.find((f) => f.end === null)?.start ?? null;
    for (const f of p.phases) if (TIMED.includes(f.stage) && f.end) spent.set(f.stage, [...(spent.get(f.stage) ?? []), ts(f.end) - ts(f.start)]);
  }
  list.sort((a, b) => (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""));

  // Development-side agents only: the business agents run the company, not this loop.
  const dev = x.agents.filter((a) => a.side === "dev");
  const wheelAgents = (stage: StageId): WheelAgent[] => dev.filter((a) => stationOf(a.name) === stage).map((a) => {
    const w = x.work[a.name];
    return { name: a.name, team: a.teamLabel, model: a.model, state: w?.state ?? "IDLE", stalled: w?.lastState === "STALLED", task: w?.running[0]?.task ?? null, since: w?.running[0]?.startedAt ?? null };
  });
  const lastNote = dev.map((a) => a.notes.length ? a.memoryUpdatedAt : null).filter((v): v is string => !!v).sort().pop() ?? null;
  const stages: FunnelStage[] = STAGES.map((s) => ({
    ...s,
    agents: wheelAgents(s.id),
    parcels: s.id === "monitor" || s.id === "coach" ? [] : list.filter((p) => p.stage === s.id),
    medianS: median(spent.get(s.id) ?? []),
    timed: spent.get(s.id)?.length ?? 0,
    ...(s.id === "coach" ? { lastRoundAt: lastNote } : {}),
  }));

  const own = x.sessions.filter((s) => !s.agent);
  const at = (p: Parcel, ...st: StageId[]) => st.includes(p.stage);
  return {
    stages,
    hub: { active: own.filter((s) => s.active).length, sessions: own.length, lastAt: own.map((s) => s.lastAt).filter((v): v is string => !!v).sort().pop() ?? null, model: own.find((s) => s.active)?.model ?? own[0]?.model ?? null },
    leadTime: { medianS: median(lead), items: lead.length },
    counts: {
      inFlight: list.filter((p) => at(p, "code", "test", "review", "release")).length,
      shipped: list.filter((p) => at(p, "ship", "operate")).length,
      waitingPush: list.filter((p) => at(p, "ship")).length,
      agentsRunning: dev.filter((a) => x.work[a.name]?.state === "RUNNING").length,
      blocked: list.filter((p) => p.blocked).length,
    },
    shippedSince: `${x.windowDays} days`,
    events: buildEvents(x),
  };
}

function buildEvents(x: FunnelInput): DevEvent[] {
  const kind = { RUNNING: "RUN.ACTIVE", FINISHED: "RUN.DONE", STALLED: "RUN.STALLED" } as const;
  const events: DevEvent[] = x.runs.map((r) => ({ at: r.lastActivity, kind: kind[r.state], agent: r.agent, text: r.task ?? "" }));
  for (const c of x.headCommits) events.push({ at: isoOfEpoch(c.at), kind: "COMMIT", agent: null, text: `${c.sha.slice(0, 7)} ${c.subject}` });
  const since = x.nowS - x.windowDays * 86400;
  for (const p of x.pushes.filter((p) => p.at >= since)) events.push({ at: isoOfEpoch(p.at), kind: "PUSHED", agent: null, text: `${x.upstream ?? "upstream"} → ${p.sha.slice(0, 7)}` });
  // A status entry lands in the same commit as its item (pflay-pmo-update), so it takes that commit's time; an entry
  // without a commit on the branch keeps its date only (midnight UTC).
  const committed = new Map<string, number>();
  for (const c of x.headCommits) if (c.item && !committed.has(c.item)) committed.set(c.item, c.at);
  for (const e of x.log.filter((e) => ts(`${e.date}T23:59:59Z`) >= since)) {
    const at = committed.get(e.id);
    events.push({ at: at ? isoOfEpoch(at) : `${e.date}T00:00:00.000Z`, kind: "STATUS", agent: "pflay-pmo", text: `${e.id} ${e.title} — ${e.stage}` });
  }
  return events.sort((a, b) => b.at.localeCompare(a.at)).slice(0, EVENTS_SHOWN);
}

// Today (UTC) hour by hour: agent runs started (and how many of them stalled) and commits on any branch.
export function buildDay(runs: Run[], commits: Commit[], nowS: number): DevDay {
  const today = dayIso(nowS);
  const hours = Array.from({ length: 24 }, (_, hour) => ({ hour, runs: 0, stalled: 0, commits: 0 }));
  for (const r of runs) {
    if (!r.startedAt || !r.startedAt.startsWith(today)) continue;
    const h = new Date(r.startedAt).getUTCHours();
    hours[h].runs += 1;
    hours[h].stalled += r.state === "STALLED" ? 1 : 0;
  }
  for (const c of commits) if (dayIso(c.at) === today) hours[new Date(c.at * 1000).getUTCHours()].commits += 1;
  return { date: today, hours };
}

// The development calendar: the repository's quarters day by day (UTC), at most four, each day with its commits on
// the branch and events — release (an item's first commit), update (dependencies, schema, API contract), go-live
// (a push to GitHub, where CI runs) and rollback (a revert).
const UPDATES: [RegExp, string][] = [
  [/^apps\/web\/package-lock\.json$/, "Web dependencies"],
  [/^(?:src\/)?backend\/pyproject\.toml$/, "Backend dependencies"],
  [/^(?:src\/)?backend\/migrations\/versions\/.+\.py$/, "Schema migration"],
  [/^shared\/api-contracts\/openapi\.json$/, "API contract"],
];
const QUARTERS_SHOWN = 4;
const qStart = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), Math.floor(d.getUTCMonth() / 3) * 3, 1));

export function calendarStart(firstCommitS: number | null, nowS: number): Date {
  let start = qStart(new Date(nowS * 1000));
  const first = firstCommitS ? qStart(new Date(firstCommitS * 1000)) : start;
  for (let i = 1; i < QUARTERS_SHOWN && start > first; i += 1) start = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - 3, 1));
  return start;
}

export function buildCalendar(headCommits: Commit[], pushes: { at: number }[], firstCommitS: number | null, nowS: number): Calendar {
  const start = calendarStart(firstCommitS, nowS);
  const quarters: Quarter[] = [];
  for (let q = new Date(start); q.getTime() <= nowS * 1000; q = new Date(Date.UTC(q.getUTCFullYear(), q.getUTCMonth() + 3, 1))) {
    const end = new Date(Date.UTC(q.getUTCFullYear(), q.getUTCMonth() + 3, 0));
    const n = Math.floor(q.getUTCMonth() / 3) + 1;
    quarters.push({ id: `${q.getUTCFullYear()}-Q${n}`, label: `Q${n} ${q.getUTCFullYear()}`, start: q.toISOString().slice(0, 10), end: end.toISOString().slice(0, 10), totals: { commits: 0, release: 0, update: 0, golive: 0, rollback: 0 } });
  }
  const days: Calendar["days"] = {};
  const day = (d: string) => (days[d] ??= { commits: 0, events: [] });
  const event = (s: number, e: Omit<CalendarEvent, "at">) => day(dayIso(s)).events.push({ ...e, at: isoOfEpoch(s) });
  const released = new Set<string>();
  for (const c of [...headCommits].reverse()) {
    day(dayIso(c.at)).commits += 1;
    if (c.item && !released.has(c.item)) {
      released.add(c.item);
      event(c.at, { kind: "release", label: `${c.item} ${titleOfSubject(c.subject)}`, item: c.item });
    }
    for (const [re, label] of UPDATES) if (c.files.some((f) => re.test(f))) event(c.at, { kind: "update", label, item: c.item });
    if (/^(revert|roll[-\s]?back)\b/i.test(c.subject)) event(c.at, { kind: "rollback", label: c.subject, item: c.item });
  }
  for (const p of pushes) event(p.at, { kind: "golive", label: "Pushed to GitHub · CI runs", item: null });
  for (const q of quarters) {
    for (const [d, v] of Object.entries(days)) {
      if (d < q.start || d > q.end) continue;
      q.totals.commits += v.commits;
      for (const e of v.events) q.totals[e.kind] += 1;
    }
  }
  return { today: dayIso(nowS), firstDay: firstCommitS ? dayIso(firstCommitS) : null, quarters, days, errors: [] };
}
