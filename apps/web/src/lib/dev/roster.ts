import "server-only";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { REPO_ROOT } from "./git";
import type { Agent, AgentTeam, MemoryNote, Side } from "./types";

// Who builds and runs PFLAY: the project's agents (.claude/agents, roster in agents/roster.json, ADR 0010), your
// user-level agents (~/.claude/agents, available in every project) and, from their runs, Claude Code's built-ins.
// Each agent with `memory: project` keeps notes in .claude/agent-memory/<agent>/: MEMORY.md indexes them, one line
// per note, `- [Title](note.md) — hook`.

export const AGENTS_DIR = path.join(REPO_ROOT, ".claude", "agents");
export const USER_AGENTS_DIR = path.join(os.homedir(), ".claude", "agents");
export const MEMORY_DIR = path.join(REPO_ROOT, ".claude", "agent-memory");
const ROSTER = path.join(REPO_ROOT, "agents", "roster.json");

// Minimal frontmatter reader: `key: value`, quoted values, `key: |` / `key: >` blocks and `  - item` lists.
export function frontmatter(text: string): Record<string, string | string[]> {
  const body = text.match(/^---\r?\n([\s\S]*?)\r?\n---/)?.[1] ?? "";
  const out: Record<string, string | string[]> = {};
  let key: string | null = null;
  let block = false;
  for (const line of body.split(/\r?\n/)) {
    const kv = line.match(/^([\w-]+):\s*(.*)$/);
    const item = line.match(/^\s+-\s+(.+)$/);
    if (kv) {
      key = kv[1];
      block = kv[2] === "|" || kv[2] === ">";
      out[key] = block ? "" : kv[2].replace(/^(["'])([\s\S]*)\1$/, "$2").replace(/\\n/g, " ");
    } else if (key && item && !block) {
      out[key] = [...(Array.isArray(out[key]) ? out[key] : []), item[1].trim()];
    } else if (key && block && line.trim()) {
      out[key] = `${out[key]} ${line.trim()}`.trim();
    }
  }
  return out;
}

const str = (v: string | string[] | undefined) => (Array.isArray(v) ? v.join(", ") : v ?? "");
const firstSentence = (s: string, max = 150) => {
  const one = s.replace(/\s+/g, " ").split(/(?<=[.!?])\s/)[0].replace(/\.$/, "");
  return one.length > max ? `${one.slice(0, max).replace(/\s\S*$/, "")}…` : one;
};

const INDEX_LINE = /^\s*-\s+\[([^\]]+)\]\(([^)]+)\)\s*(?:[—–-]+\s*(.*))?$/;
export function readMemory(name: string): { notes: MemoryNote[]; updatedAt: string | null } {
  const dir = path.join(MEMORY_DIR, name);
  if (!/^[a-z0-9][a-z0-9-]*$/.test(name) || !existsSync(dir)) return { notes: [], updatedAt: null };
  const files = readdirSync(dir).filter((f) => f.endsWith(".md")).map((f) => path.join(dir, f));
  const index = path.join(dir, "MEMORY.md");
  const notes = existsSync(index)
    ? readFileSync(index, "utf8").split("\n").flatMap((line) => {
        const m = line.match(INDEX_LINE);
        return m ? [{ title: m[1].trim(), file: m[2].trim(), hook: (m[3] ?? "").trim() }] : [];
      })
    : [];
  const newest = files.length ? Math.max(...files.map((f) => statSync(f).mtimeMs)) : null;
  return { notes, updatedAt: newest ? new Date(newest).toISOString() : null };
}

// DevOps stages, in process order: work flows Plan → Build → Document → Verify on the development side, with your
// user-level agents and Claude Code's built-ins beside them; the business agents run the Business machine (ops).
export const DEVOPS_STAGES: { id: string; label: string; side: Side; source: string }[] = [
  { id: "plan", label: "Plan", side: "dev", source: "pflay-pmo · Plan" },
  { id: "build", label: "Build", side: "dev", source: "pflay-web · pflay-backend · pflay-ios" },
  { id: "document", label: "Document", side: "dev", source: "pflay-docs" },
  { id: "verify", label: "Verify", side: "dev", source: "pflay-reviewer" },
  { id: "user", label: "User-level", side: "dev", source: "~/.claude/agents" },
  { id: "helpers", label: "Built-in helpers", side: "dev", source: "Claude Code built-in" },
  { id: "coordinate", label: "Coordinate", side: "ops", source: "biz-coordinator" },
  { id: "run", label: "Run functions", side: "ops", source: "biz-* function agents" },
];
const ENGINEERING_STAGE: Record<string, string> = {
  "pflay-pmo": "plan", "pflay-web": "build", "pflay-backend": "build", "pflay-ios": "build", "pflay-docs": "document", "pflay-reviewer": "verify",
};
export function devopsStage(name: string, team: AgentTeam): string {
  if (team === "engineering") return ENGINEERING_STAGE[name] ?? "build";
  if (team === "business") return name === "biz-coordinator" ? "coordinate" : "run";
  if (team === "user") return "user";
  return name === "Plan" ? "plan" : "helpers";
}
export const sideOf = (stage: string): Side => DEVOPS_STAGES.find((s) => s.id === stage)?.side ?? "dev";

const TEAM_LABEL: Record<AgentTeam, string> = { engineering: "Engineering", business: "Business", user: "User-level", "built-in": "Built-in" };

function agentFrom(file: string, team: AgentTeam, roster: Map<string, { title?: string; team?: string }>, source: string): Agent | null {
  const fm = frontmatter(readFileSync(file, "utf8"));
  const name = str(fm.name) || path.basename(file, ".md");
  const r = roster.get(name);
  const realTeam: AgentTeam = team === "user" ? "user" : r?.team === "business" ? "business" : "engineering";
  const tools = str(fm.tools);
  const description = str(fm.description);
  const memory = str(fm.memory) || null;
  const stage = devopsStage(name, realTeam);
  return {
    name,
    team: realTeam,
    teamLabel: TEAM_LABEL[realTeam],
    title: r?.title ?? firstSentence(description, 60),
    summary: firstSentence(description),
    model: str(fm.model) || "inherit",
    // Business agents may write drafts but never change app code (agents/CHARTER.md).
    editsCode: realTeam !== "business" && (!tools || /\b(Edit|Write|MultiEdit)\b/.test(tools)),
    memory,
    ...(() => { const m = memory ? readMemory(name) : { notes: [], updatedAt: null }; return { notes: m.notes, memoryUpdatedAt: m.updatedAt }; })(),
    stage,
    side: sideOf(stage),
    source,
  };
}

export function readAgents(): Agent[] {
  let roster = new Map<string, { title?: string; team?: string }>();
  try {
    const json = JSON.parse(readFileSync(ROSTER, "utf8")) as { agents: { id: string; title?: string; team?: string }[] };
    roster = new Map(json.agents.map((a) => [a.id, a]));
  } catch {
    // no roster: titles fall back to the description
  }
  const read = (dir: string, team: AgentTeam, source: string) =>
    existsSync(dir)
      ? readdirSync(dir).filter((f) => f.endsWith(".md")).sort().flatMap((f) => {
          try {
            const a = agentFrom(path.join(dir, f), team, roster, source);
            return a ? [a] : [];
          } catch {
            return [];
          }
        })
      : [];
  const project = read(AGENTS_DIR, "engineering", ".claude/agents");
  const names = new Set(project.map((a) => a.name));
  // A project agent shadows a user-level one of the same name, as in Claude Code.
  const user = read(USER_AGENTS_DIR, "user", "~/.claude/agents").filter((a) => !names.has(a.name));
  const order: AgentTeam[] = ["engineering", "business", "user"];
  return [...project, ...user].sort((a, b) => order.indexOf(a.team) - order.indexOf(b.team));
}

// A Claude Code built-in seen only in runs (Explore, Plan, general-purpose…).
export function builtInAgent(name: string, model: string | null): Agent {
  const stage = devopsStage(name, "built-in");
  return {
    name, team: "built-in", teamLabel: TEAM_LABEL["built-in"], title: "Claude Code built-in", summary: "Claude Code built-in agent.",
    model: model ?? "inherit", editsCode: name === "general-purpose", memory: null, notes: [], memoryUpdatedAt: null, stage, side: sideOf(stage), source: "Claude Code built-in",
  };
}
