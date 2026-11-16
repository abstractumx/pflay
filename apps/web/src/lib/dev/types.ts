// The Development board's payload (GET /api/dev/board), shared by the server builder (lib/dev/*.ts, server only) and
// the Development sector's client pages. Times are ISO strings (UTC), durations seconds, costs US dollars at Claude
// API list prices (an estimate, never a bill). Work items are the PMO board's `AE-###` ids.

export type Tone = "good" | "warning" | "error" | "neutral";
export type RunState = "RUNNING" | "STALLED" | "FINISHED";
export type Side = "dev" | "ops";
// The development funnel, the DevOps loop: dev loop on top, ops loop below, Coach on the way back to Plan.
export type StageId = "plan" | "code" | "test" | "review" | "release" | "ship" | "operate" | "monitor" | "coach";

export interface Tokens { input: number; output: number; cacheRead: number; cacheWrite5m: number; cacheWrite1h: number }
export interface ToolCounts { edits: number; commands: number; reads: number; other: number }
export interface CodeOutput { commits: number; added: number; deleted: number }

// One subagent run, from Claude Code's own record of it (~/.claude/projects/<project>/<session>/subagents/).
export interface Run {
  id: string;
  session: string;
  agent: string;
  // A Claude Code built-in (Explore, Plan, general-purpose…), not a defined agent.
  builtIn: boolean;
  task: string | null;
  item: string | null;
  state: RunState;
  worktree: string | null;
  lastActivity: string;
  startedAt: string | null;
  endedAt: string | null;
  elapsedS: number | null;
  turns: number;
  tokens: Tokens;
  tools: ToolCounts;
  modelId: string | null;
  costUsd: number | null;
  output: CodeOutput;
}

export interface AgentStats {
  runs: number;
  finished: number;
  stalled: number;
  successRate: number | null;
  medianS: number | null;
  tokensOut: number;
  edits: number;
  commands: number;
  reads: number;
  costUsd: number | null;
  commits: number;
  linesAdded: number;
  linesDeleted: number;
}

export interface MemoryNote { title: string; file: string; hook: string }

export type AgentTeam = "engineering" | "business" | "user" | "built-in";
export interface Agent {
  name: string;
  team: AgentTeam;
  teamLabel: string;
  title: string;
  summary: string;
  model: string;
  editsCode: boolean;
  memory: string | null;
  notes: MemoryNote[];
  memoryUpdatedAt: string | null;
  // DevOps stage (DevOps players) and side.
  stage: string;
  side: Side;
  source: string;
}

export interface OwnedItem { id: string; table: string; text: string }
export interface AgentWork {
  state: "RUNNING" | "IDLE";
  running: Run[];
  stalled: Run[];
  finished: Run[];
  finishedCount: number;
  lastActivity: string | null;
  lastState: RunState | null;
  openItems: OwnedItem[];
  stats: AgentStats;
  history: Run[];
  // Built from the data above only, never model-generated, so it always matches the page.
  statusUpdate: string;
}

// PMO/pipeline.md, read as a board.
export type BoardStage = "in_progress" | "review" | "next" | "backlog" | "blocked" | "done";
export interface BoardRow { id: string | null; cells: string[]; state: Tone }
export interface BoardTable { key: BoardStage; title: string; columns: string[]; rows: BoardRow[]; tone: Tone }
export interface BoardSummary {
  asOf: string | null;
  lastReviewed: string | null;
  // What the board's Summary line says, against the rows actually in each table.
  claimed: Partial<Record<BoardStage, number>>;
  counts: Record<BoardStage, number>;
  mismatch: string[];
  perimeter: number;
  toComplete: number;
  notScheduled: number;
  total: number;
  estimateS: number | null;
  unestimated: number;
}
export interface Board { source: string; owner: string; summary: BoardSummary; tables: BoardTable[]; missing: string[]; error: string | null }
export interface BoardSync {
  error: string | null;
  // Item ids committed on the branch that the board never names.
  unrecorded: string[];
  // Item ids committed on the branch without a status-log entry.
  noLogEntry: string[];
  // Commits since the PMO started that carry no item id.
  untagged: { sha: string; subject: string; at: string }[];
  boardDirty: boolean;
  logDirty: boolean;
  headItem: string | null;
  headSha: string | null;
  boardSha: string | null;
  boardAt: string | null;
}
// PMO/status-log.md: one entry per implementation, newest first.
export interface StatusEntry { date: string; id: string; title: string; stage: string; fields: { label: string; text: string }[] }

export interface Phase { stage: StageId; start: string; end: string | null }
export interface Parcel {
  id: string;
  title: string;
  stage: StageId;
  agents: string[];
  worktree: string | null;
  lastActivity: string | null;
  detail: string;
  phases: Phase[];
  enteredAt: string | null;
  blocked: boolean;
}
export interface WheelAgent { name: string; team: string; model: string; state: "RUNNING" | "IDLE"; stalled: boolean; task: string | null; since: string | null }
export interface FunnelStage {
  id: StageId;
  label: string;
  loop: Side;
  agents: WheelAgent[];
  parcels: Parcel[];
  medianS: number | null;
  timed: number;
  lastRoundAt?: string | null;
}
export type EventKind = "RUN.ACTIVE" | "RUN.DONE" | "RUN.STALLED" | "COMMIT" | "PUSHED" | "STATUS";
export interface DevEvent { at: string; kind: EventKind; agent: string | null; text: string }
export interface Pipeline {
  stages: FunnelStage[];
  // Where the loops cross: your interactive Claude Code sessions, which dispatch every agent.
  hub: { active: number; sessions: number; lastAt: string | null; model: string | null };
  leadTime: { medianS: number | null; items: number };
  counts: { inFlight: number; shipped: number; waitingPush: number; agentsRunning: number; blocked: number };
  shippedSince: string;
  events: DevEvent[];
}

export interface DevopsStage { id: string; label: string; side: Side; source: string; agents: string[]; spawned: number }
export interface Devops {
  sides: Record<Side, string>;
  stages: DevopsStage[];
  totals: {
    agents: number;
    spawned: number;
    finished: number;
    successRate: number | null;
    medianS: number | null;
    agentTimeS: number;
    linesAdded: number;
    linesDeleted: number;
    commits: number;
  };
}

export interface SphereNode { id: string; label: string; team: string; band: string; runs: number; running: number; sent: number; lastTask: string | null; lastAt: string | null }
export type LinkKind = "dispatch" | "item" | "declared";
export interface SphereLink { from: string; to: string; kind: LinkKind; runs: number; running: number; lastAt: string | null; how: string | null }
export interface Sphere { windowDays: number; bands: { id: string; label: string }[]; nodes: SphereNode[]; links: SphereLink[] }

export interface DevDay { date: string; hours: { hour: number; runs: number; stalled: number; commits: number }[] }

export type CalendarKind = "release" | "update" | "golive" | "rollback";
export interface CalendarEvent { kind: CalendarKind; at: string; label: string; item: string | null }
export interface Quarter {
  id: string;
  label: string;
  start: string;
  end: string;
  totals: { commits: number; release: number; update: number; golive: number; rollback: number };
}
export interface Calendar { today: string; firstDay: string | null; quarters: Quarter[]; days: Record<string, { commits: number; events: CalendarEvent[] }>; errors: string[] }

export type BudgetStatus = "live" | "awaiting_push" | "in_progress";
export interface BudgetRow {
  id: string;
  title: string;
  description: string;
  status: BudgetStatus;
  releasedAt: string | null;
  commits: number;
  linesAdded: number;
  linesDeleted: number;
  runs: number;
  sessions: number;
  workS: number;
  costUsd: number | null;
  announcement: string | null;
}
export interface Budget {
  windowDays: number;
  rows: BudgetRow[];
  unattributed: { runs: number; sessions: number; workS: number; costUsd: number };
  runsUsd: number;
  sessionsUsd: number;
  totalUsd: number;
  forecast: { estimateS: number | null; usdPerWorkHour: number | null; expectedUsd: number | null; workSPerDay: number; calendarS: number | null };
}

export interface Worktree {
  name: string;
  path: string;
  branch: string;
  state: "WORKING" | "READY" | "IDLE";
  item: string | null;
  commitsUnmerged: number;
  changedFiles: number;
  areas: string[];
  lastActivity: string | null;
  locked: boolean;
}

export interface Repo {
  name: string;
  remote: string | null;
  branch: string;
  upstream: string | null;
  ahead: number;
  behind: number;
  dirty: number;
  head: { sha: string; subject: string; at: string } | null;
}
export interface Host { cpuPercent: number | null; cpuCount: number; loadAvg: [number, number, number]; memory: { totalBytes: number; freeBytes: number; percent: number } }
export interface Backend { ok: boolean; ms: number | null; url: string; detail: string }

export interface DevBoard {
  generatedAt: string;
  windowDays: number;
  prices: string;
  repo: Repo;
  agents: Agent[];
  work: Record<string, AgentWork>;
  worktrees: Worktree[];
  board: Board;
  sync: BoardSync;
  log: StatusEntry[];
  pipeline: Pipeline;
  devops: Devops;
  sphere: Sphere;
  today: DevDay;
  calendar: Calendar;
  budget: Budget;
  memoryRoot: string;
  host: Host;
  backend: Backend;
}
