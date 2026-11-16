import "server-only";
import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { REPO_ROOT, itemOfSubject, itemOfText } from "./git";
import type { Run, RunState, ToolCounts, Tokens } from "./types";

// What the agents are doing: Claude Code's own record of this project, read only.
//
// Every subagent run has `<run id>.meta.json` (agent type, the task it was given, its worktree, `finished` once it
// ends) next to its transcript `<run id>.jsonl`, under ~/.claude/projects/<project key>/<session>/subagents/. An
// unfinished run whose files moved within ACTIVE_WINDOW_S is RUNNING; one that went quiet is STALLED (its session
// ended or crashed before the agent finished). A top-level `<session>.jsonl` is one of your own sessions.
//
// A transcript gives each run's effort: first and last timestamp, assistant turns, tokens and tool calls. One API
// response is logged over several lines repeating its `usage`, so tokens count once per message id. Transcripts only
// grow, so each is read on from where the previous build stopped. Only numbers and the task line leave this module,
// never transcript text.

export const PROJECTS_DIR = path.join(os.homedir(), ".claude", "projects");
// Claude Code names a project's folder after its path, every non-alphanumeric character a dash.
export const projectKey = (root: string) => root.replace(/[^A-Za-z0-9]/g, "-");
export const projectDir = () => path.join(PROJECTS_DIR, projectKey(REPO_ROOT));
export const ACTIVE_WINDOW_S = 15 * 60;
// Pauses longer than this between two messages of a session are not working time.
const IDLE_GAP_S = 600;

// Claude API list prices, $ per million tokens: input, output, cache read (claude-api skill, models table cached
// 2026-11-03). First prefix match wins, so longer ids come first. Cache writes bill 1.25x input (5-minute) or 2x
// input (1-hour). Claude Haiku 5.5 bills a second card ($0.50 / $2.50) on prompts over 100K tokens. A response in
// fast mode (`usage.speed: "fast"`) bills twice the standard rate (Opus 5.5 $8 / $40, Fable 5.2 $16 / $80…).
export const PRICES_AS_OF = "Claude API list prices · 2026-11-03";
const FAST_MULTIPLIER = 2;
const LIST_PRICES: [string, number, number, number][] = [
  ["claude-fable-5-2", 8, 40, 0.2], ["claude-mythos-5-2", 8, 40, 0.2],
  ["claude-fable-5-1", 10, 50, 0.25], ["claude-mythos-5-1", 10, 50, 0.25],
  ["claude-fable-5", 10, 50, 1], ["claude-mythos-5", 10, 50, 1],
  ["claude-opus-5-5", 4, 20, 0.2], ["claude-opus-5", 5, 25, 0.5],
  // Opus 4 (dated id claude-opus-4-2025…) and 4.1 kept the old Opus price; Opus 4.5 and later are $5 / $25.
  ["claude-opus-4-1", 15, 75, 1.5], ["claude-opus-4-2025", 15, 75, 1.5], ["claude-opus-4", 5, 25, 0.5],
  ["claude-sonnet-5-5", 2, 10, 0.1], ["claude-sonnet-5", 2, 10, 0.2], ["claude-sonnet-4", 3, 15, 0.3],
  ["claude-haiku-5-5", 0.1, 0.5, 0.01], ["claude-haiku-4", 1, 5, 0.1],
];
const HAIKU_LONG = { input: 0.5, output: 2.5, cacheRead: 0.05, over: 100_000 };

interface Usage { speed?: string; input_tokens?: number; output_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; cache_creation?: { ephemeral_1h_input_tokens?: number } }
const zeroTokens = (): Tokens => ({ input: 0, output: 0, cacheRead: 0, cacheWrite5m: 0, cacheWrite1h: 0 });

export function tokensOf(u: Usage): Tokens {
  const w1h = u.cache_creation?.ephemeral_1h_input_tokens ?? 0;
  return {
    input: u.input_tokens ?? 0,
    output: u.output_tokens ?? 0,
    cacheRead: u.cache_read_input_tokens ?? 0,
    cacheWrite1h: w1h,
    cacheWrite5m: Math.max(0, (u.cache_creation_input_tokens ?? 0) - w1h),
  };
}

// One API response at list prices; null for a model without a known price.
export function messageCost(model: string | null, t: Tokens, fast = false): number | null {
  const p = model ? LIST_PRICES.find(([prefix]) => model.startsWith(prefix)) : undefined;
  if (!p) return null;
  let [, pin, pout, pread] = p;
  if (p[0] === "claude-haiku-5-5" && t.input + t.cacheRead + t.cacheWrite5m + t.cacheWrite1h > HAIKU_LONG.over) {
    [pin, pout, pread] = [HAIKU_LONG.input, HAIKU_LONG.output, HAIKU_LONG.cacheRead];
  }
  const standard = (t.input * pin + t.output * pout + t.cacheRead * pread + t.cacheWrite5m * 1.25 * pin + t.cacheWrite1h * 2 * pin) / 1e6;
  return fast ? standard * FAST_MULTIPLIER : standard;
}

const addTokens = (a: Tokens, b: Tokens): Tokens => ({
  input: a.input + b.input, output: a.output + b.output, cacheRead: a.cacheRead + b.cacheRead,
  cacheWrite5m: a.cacheWrite5m + b.cacheWrite5m, cacheWrite1h: a.cacheWrite1h + b.cacheWrite1h,
});

const TOOL_KINDS: Record<string, keyof ToolCounts> = {
  Edit: "edits", Write: "edits", MultiEdit: "edits", NotebookEdit: "edits", Bash: "commands", Read: "reads", Grep: "reads", Glob: "reads",
};
// A Bash call that commits (`git commit`, `git commit-tree`); its item is the `[AE-###]` in the message.
const COMMIT_COMMAND = /\bgit\b[^\n;&|]*?\bcommit(?:-tree)?\b/;

interface Message { at: string | null; model: string | null; tokens: Tokens; fast: boolean }
interface Entry {
  offset: number;
  first: string | null;
  last: string | null;
  messages: Map<string, Message>;
  models: Map<string, number>;
  tools: ToolCounts;
  // message id → item the commit it ran carries
  commits: Map<string, string>;
  agentSetting: string | null;
}
const transcripts = new Map<string, Entry>();

function readNew(file: string, entry: Entry, size: number) {
  const fd = openSync(file, "r");
  let data: Buffer;
  try {
    data = Buffer.alloc(size - entry.offset);
    readSync(fd, data, 0, data.length, entry.offset);
  } finally {
    closeSync(fd);
  }
  const end = data.lastIndexOf(0x0a) + 1;
  entry.offset += end;
  for (const raw of data.subarray(0, end).toString("utf8").split("\n")) {
    if (!raw) continue;
    let line: { type?: string; timestamp?: string; agentSetting?: string; message?: { id?: string; model?: string; usage?: Usage; content?: unknown } };
    try {
      line = JSON.parse(raw);
    } catch {
      continue;
    }
    if (line.type === "agent-setting" && line.agentSetting) entry.agentSetting = line.agentSetting;
    const at = line.timestamp ?? null;
    if (at) {
      entry.first ??= at;
      entry.last = at;
    }
    const msg = line.type === "assistant" ? line.message : undefined;
    if (!msg) continue;
    const model = msg.model && msg.model !== "<synthetic>" ? msg.model : null;
    if (model) entry.models.set(model, (entry.models.get(model) ?? 0) + 1);
    if (msg.id && msg.usage && !entry.messages.has(msg.id)) entry.messages.set(msg.id, { at, model, tokens: tokensOf(msg.usage), fast: msg.usage.speed === "fast" });
    else if (msg.id && msg.usage) Object.assign(entry.messages.get(msg.id)!, { tokens: tokensOf(msg.usage), fast: msg.usage.speed === "fast" });
    if (!Array.isArray(msg.content)) continue;
    for (const block of msg.content as { type?: string; name?: string; input?: { command?: unknown } }[]) {
      if (block?.type !== "tool_use") continue;
      entry.tools[TOOL_KINDS[block.name ?? ""] ?? "other"] += 1;
      const command = block.name === "Bash" ? block.input?.command : null;
      if (typeof command === "string" && COMMIT_COMMAND.test(command) && msg.id) {
        const item = itemOfSubject(command);
        if (item) entry.commits.set(msg.id, item);
      }
    }
  }
}

function transcript(file: string): Entry {
  let entry = transcripts.get(file);
  const size = existsSync(file) ? statSync(file).size : 0;
  if (!entry || size < entry.offset) {
    entry = { offset: 0, first: null, last: null, messages: new Map(), models: new Map(), tools: { edits: 0, commands: 0, reads: 0, other: 0 }, commits: new Map(), agentSetting: null };
    transcripts.set(file, entry);
  }
  if (size > entry.offset) readNew(file, entry, size);
  return entry;
}

const topModel = (e: Entry) => [...e.models.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
const costOf = (msgs: Iterable<Message>) => {
  let total = 0, priced = false;
  for (const m of msgs) {
    const c = messageCost(m.model, m.tokens, m.fast);
    if (c !== null) { total += c; priced = true; }
  }
  return priced ? Math.round(total * 10000) / 10000 : null;
};
const seconds = (a: string | null, b: string | null) => (a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 100) / 10 : null);

// Subagent runs of the last `windowS`, newest activity first.
export function readRuns(nowS: number, windowS: number): Run[] {
  const dir = projectDir();
  if (!existsSync(dir)) return [];
  const runs: Run[] = [];
  for (const session of readdirSync(dir, { withFileTypes: true })) {
    if (!session.isDirectory()) continue;
    const sub = path.join(dir, session.name, "subagents");
    if (!existsSync(sub)) continue;
    for (const name of readdirSync(sub)) {
      if (!name.endsWith(".meta.json")) continue;
      try {
        const metaFile = path.join(sub, name);
        const id = name.slice(0, -".meta.json".length);
        const tFile = path.join(sub, `${id}.jsonl`);
        const meta = JSON.parse(readFileSync(metaFile, "utf8")) as { agentType?: string; isBuiltIn?: boolean; description?: string; finished?: boolean; worktreePath?: string };
        if (!meta.agentType) continue;
        const last = Math.max(...[metaFile, tFile].filter(existsSync).map((f) => statSync(f).mtimeMs / 1000));
        if (nowS - last > windowS) continue;
        const state: RunState = meta.finished ? "FINISHED" : nowS - last <= ACTIVE_WINDOW_S ? "RUNNING" : "STALLED";
        const e = transcript(tFile);
        const task = (meta.description ?? "").split(/\s+/).join(" ").trim() || null;
        const tokens = [...e.messages.values()].reduce((s, m) => addTokens(s, m.tokens), zeroTokens());
        runs.push({
          id,
          session: session.name,
          agent: meta.agentType,
          builtIn: meta.isBuiltIn === true,
          task,
          item: itemOfText(task),
          state,
          worktree: meta.worktreePath ? path.basename(meta.worktreePath) : null,
          lastActivity: new Date(last * 1000).toISOString(),
          startedAt: e.first,
          endedAt: e.last,
          elapsedS: seconds(e.first, e.last),
          turns: e.messages.size,
          tokens,
          tools: { ...e.tools },
          modelId: topModel(e),
          costUsd: costOf(e.messages.values()),
          output: { commits: 0, added: 0, deleted: 0 },
        });
      } catch {
        // an unreadable record is skipped, never fatal
      }
    }
  }
  return runs.sort((a, b) => b.lastActivity.localeCompare(a.lastActivity));
}

// One of your own sessions, split at its item commits: the messages up to and including the one that ran an
// `[AE-###]` commit are that item's work; the messages after its last commit belong to no item until it commits.
export interface Segment { session: string; item: string | null; startedAt: string; endedAt: string; messages: number; workS: number; costUsd: number | null }
export interface SessionInfo { id: string; agent: string | null; lastAt: string | null; model: string | null; active: boolean }

function segment(session: string, item: string | null, msgs: Message[], sinceS: number): Segment | null {
  const kept = msgs.filter((m) => m.at && Date.parse(m.at) / 1000 >= sinceS);
  if (!kept.length) return null;
  const times = kept.map((m) => Date.parse(m.at!) / 1000);
  let work = 0;
  for (let i = 1; i < times.length; i += 1) if (times[i] - times[i - 1] <= IDLE_GAP_S) work += times[i] - times[i - 1];
  return { session, item, startedAt: kept[0].at!, endedAt: kept[kept.length - 1].at!, messages: kept.length, workS: Math.round(work * 10) / 10, costUsd: costOf(kept) };
}

export function readSessions(nowS: number, windowS: number): { segments: Segment[]; sessions: SessionInfo[] } {
  const dir = projectDir();
  const segments: Segment[] = [];
  const sessions: SessionInfo[] = [];
  if (!existsSync(dir)) return { segments, sessions };
  const sinceS = nowS - windowS;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".jsonl")) continue;
    const file = path.join(dir, name);
    try {
      const mtime = statSync(file).mtimeMs / 1000;
      if (mtime < sinceS) continue;
      const e = transcript(file);
      const id = name.slice(0, -".jsonl".length);
      sessions.push({ id, agent: e.agentSetting, lastAt: e.last, model: topModel(e), active: nowS - mtime <= ACTIVE_WINDOW_S });
      let current: Message[] = [];
      for (const [msgId, m] of e.messages) {
        current.push(m);
        const item = e.commits.get(msgId);
        if (item) {
          const s = segment(id, item, current, sinceS);
          if (s) segments.push(s);
          current = [];
        }
      }
      const rest = segment(id, null, current, sinceS);
      if (rest) segments.push(rest);
    } catch {
      // skipped
    }
  }
  return { segments, sessions };
}
