import "server-only";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { API_URL } from "@/lib/api";
import { PRICES_AS_OF, readRuns, readSessions } from "./claude";
import { buildBudget } from "./budget";
import { buildCalendar, buildDay, buildPipeline, calendarStart } from "./funnel";
import { REPO_ROOT, commits, pushes, readRepo, readWorktrees, shaSet, tryGit, upstream } from "./git";
import { boardText, readBoard, readStatusLog, readSync } from "./pmo";
import { MEMORY_DIR, builtInAgent, readAgents } from "./roster";
import { agentWork, buildDevops, buildSphere, ownedItems, withOutput } from "./team";
import type { Backend, DevBoard, Host } from "./types";

// The Development sector's view (GET /api/dev/board, SEC-07): who builds PFLAY and where the work stands, read live
// from the repository (git), the PMO board and status log, the agent team (.claude/agents, agents/roster.json, your
// ~/.claude/agents) and Claude Code's records of every session and agent run (~/.claude/projects). Read only.
//
// It is a local development tool: it reads this checkout and your home folder, so it answers only under `next dev`
// or when PFLAY_DEVBOARD=1 is set; a production build without the flag returns 404 and reads nothing.

// PFLAY ships far less often than a 24-hour window shows, and Claude Code keeps transcripts 30 days by default.
export const WINDOW_DAYS = 30;
const CACHE_MS = 15_000;

export const devBoardEnabled = () => process.env.NODE_ENV === "development" || process.env.PFLAY_DEVBOARD === "1";

// Host CPU is a delta between two reads, so the board's poll sets its window.
let lastCpu: { idle: number; total: number } | null = null;
function readHost(): Host {
  const cpus = os.cpus();
  const now = cpus.reduce((s, c) => {
    const t = c.times;
    return { idle: s.idle + t.idle, total: s.total + t.user + t.nice + t.sys + t.idle + t.irq };
  }, { idle: 0, total: 0 });
  const cpuPercent = lastCpu && now.total > lastCpu.total ? Math.round((1 - (now.idle - lastCpu.idle) / (now.total - lastCpu.total)) * 1000) / 10 : null;
  lastCpu = now;
  const [a, b, c] = os.loadavg();
  const total = os.totalmem(), free = availableMemory();
  return { cpuPercent, cpuCount: cpus.length, loadAvg: [a, b, c].map((v) => Math.round(v * 100) / 100) as [number, number, number], memory: { totalBytes: total, freeBytes: free, percent: Math.round((1 - free / total) * 1000) / 10 } };
}

// macOS reports only never-used pages as free, so RAM always reads ~100% used; what can be handed out at once is
// free + inactive + speculative pages (as Activity Monitor and psutil count it). Elsewhere os.freemem() is right.
function availableMemory(): number {
  if (process.platform !== "darwin") return os.freemem();
  try {
    const out = execFileSync("vm_stat", { encoding: "utf8", timeout: 2000 });
    const page = Number(out.match(/page size of (\d+) bytes/)?.[1] ?? 4096);
    const pages = (label: string) => Number(out.match(new RegExp(`Pages ${label}:\\s+(\\d+)`))?.[1] ?? 0);
    return (pages("free") + pages("inactive") + pages("speculative")) * page;
  } catch {
    return os.freemem();
  }
}

async function readBackend(): Promise<Backend> {
  const url = `${API_URL}/health`;
  const t0 = performance.now();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(1500), cache: "no-store" });
    const ms = Math.round(performance.now() - t0);
    return { ok: res.ok, ms, url: API_URL, detail: res.ok ? `answered in ${ms} ms` : `HTTP ${res.status}` };
  } catch {
    return { ok: false, ms: null, url: API_URL, detail: "not reachable (start it with `make dev` in src/backend/)" };
  }
}

export async function buildDevBoard(): Promise<DevBoard> {
  const nowS = Date.now() / 1000;
  const windowS = WINDOW_DAYS * 86400;
  const up = upstream();
  const pushed = up ? shaSet(up) : null;
  const pushList = pushes(up);
  const firstCommit = Number(tryGit(["log", "--max-parents=0", "--format=%ct", "HEAD"])?.trim().split("\n").pop()) || null;
  const calStart = calendarStart(firstCommit, nowS);
  const sinceWindow = new Date((nowS - windowS) * 1000);
  const calendarCommits = commits((calStart < sinceWindow ? calStart : sinceWindow).toISOString(), "HEAD");
  const headCommits = calendarCommits.filter((c) => c.at >= nowS - windowS);
  const allCommits = commits(`${WINDOW_DAYS}.days`);

  const roster = readAgents();
  const board = readBoard();
  const log = readStatusLog();
  const { segments, sessions } = readSessions(nowS, windowS);
  const editors = new Set(roster.filter((a) => a.editsCode).map((a) => a.name));
  const runs = withOutput(readRuns(nowS, windowS), allCommits, editors);
  // Built-ins that ran (Explore, Plan, general-purpose…) join the team they worked with.
  const known = new Set(roster.map((a) => a.name));
  const builtIns = [...new Set(runs.map((r) => r.agent))].filter((n) => !known.has(n)).map((n) => builtInAgent(n, runs.find((r) => r.agent === n)?.modelId ?? null));
  const agents = [...roster, ...builtIns];
  const owned = ownedItems(board);
  const work = Object.fromEntries(agents.map((a) => [a.name, agentWork(a.name, runs, owned.get(a.name) ?? [], WINDOW_DAYS)]));
  const worktrees = readWorktrees();

  return {
    generatedAt: new Date().toISOString(),
    windowDays: WINDOW_DAYS,
    prices: PRICES_AS_OF,
    repo: readRepo(),
    agents,
    work,
    worktrees,
    board,
    sync: readSync(boardText(), log),
    log,
    pipeline: buildPipeline({ agents, work, runs, segments, sessions, board, log, headCommits, pushed, upstream: up, pushes: pushList, worktrees, windowDays: WINDOW_DAYS, nowS }),
    devops: buildDevops(agents, work, runs),
    sphere: buildSphere(agents, runs, sessions, WINDOW_DAYS),
    today: buildDay(runs, allCommits, nowS),
    calendar: buildCalendar(calendarCommits, pushList, firstCommit, nowS),
    budget: buildBudget({ board, headCommits, pushed, runs, segments, windowDays: WINDOW_DAYS }),
    memoryRoot: path.relative(REPO_ROOT, MEMORY_DIR),
    host: readHost(),
    backend: await readBackend(),
  };
}

// git and transcript reads take a moment; the pages poll every 15 s, so one build serves every page and the bar.
let cache: { at: number; payload: DevBoard } | null = null;
let pending: Promise<DevBoard> | null = null;
export async function devBoard(): Promise<DevBoard> {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.payload;
  pending ??= buildDevBoard().then((payload) => {
    cache = { at: Date.now(), payload };
    return payload;
  }).finally(() => {
    pending = null;
  });
  return pending;
}
