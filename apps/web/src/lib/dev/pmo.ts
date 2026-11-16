import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { REPO_ROOT, itemOfSubject, itemOfText, tryGit } from "./git";
import type { Board, BoardStage, BoardSummary, BoardSync, BoardTable, StatusEntry, Tone } from "./types";

// The project plan read live: PMO/pipeline.md (the delivery board the pflay-pmo agent keeps, items AE-### moving
// Backlog → Next → In progress → Review → Done, or Blocked) and PMO/status-log.md (one entry per implementation,
// newest first). Both are written by the pflay-pmo-update skill in the same commit as each change. Read only.

export const BOARD_FILE = "PMO/pipeline.md";
export const LOG_FILE = "PMO/status-log.md";
export const BOARD_OWNER = "pflay-pmo";

// Board sections by heading (prefix match), with the stage and tone their rows carry.
const SECTIONS: { key: BoardStage; heading: string; title: string; tone: Tone }[] = [
  { key: "in_progress", heading: "In progress", title: "In progress", tone: "warning" },
  { key: "review", heading: "Review", title: "Review", tone: "warning" },
  { key: "blocked", heading: "Blocked", title: "Blocked", tone: "error" },
  { key: "next", heading: "Next", title: "Next (agreed order)", tone: "neutral" },
  { key: "backlog", heading: "Backlog", title: "Backlog", tone: "neutral" },
  { key: "done", heading: "Done", title: "Done", tone: "good" },
];
const SUMMARY_WORDS: Record<string, BoardStage> = { done: "done", review: "review", "in progress": "in_progress", next: "next", backlog: "backlog", blocked: "blocked" };

const cellsOf = (line: string) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());

// "45m", "3h", "1.5d" (a working day is 8 h) → seconds.
function estimateOf(text: string): number | null {
  const m = text.trim().match(/^(\d+(?:\.\d+)?)\s*(m|min|h|d)$/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Math.round(n * ({ m: 60, min: 60, h: 3600, d: 8 * 3600 }[m[2].toLowerCase()] ?? 0));
}

export function readBoard(): Board {
  const file = path.join(REPO_ROOT, BOARD_FILE);
  const empty: BoardSummary = {
    asOf: null, lastReviewed: null, claimed: {}, counts: { in_progress: 0, review: 0, next: 0, backlog: 0, blocked: 0, done: 0 }, mismatch: [],
    perimeter: 0, toComplete: 0, notScheduled: 0, total: 0, estimateS: null, unestimated: 0,
  };
  if (!existsSync(file)) return { source: BOARD_FILE, owner: BOARD_OWNER, summary: empty, tables: [], missing: [], error: `${BOARD_FILE} not found` };
  const text = readFileSync(file, "utf8");
  const sections = text.split(/^## /m).slice(1).map((s) => {
    const nl = s.indexOf("\n");
    return { heading: s.slice(0, nl).trim(), body: s.slice(nl + 1) };
  });
  const tables: BoardTable[] = [];
  const missing: string[] = [];
  let estimateS = 0, estimated = 0;
  for (const def of SECTIONS) {
    const sec = sections.find((s) => s.heading.toLowerCase().startsWith(def.heading.toLowerCase()));
    if (!sec) {
      missing.push(def.heading);
      continue;
    }
    const lines = sec.body.split("\n").filter((l) => l.trim().startsWith("|"));
    const columns = lines.length ? cellsOf(lines[0]) : [];
    const est = columns.findIndex((c) => /^estimate$/i.test(c));
    const rows = lines.slice(2).map(cellsOf).filter((cells) => cells.some(Boolean)).map((cells) => {
      if (est >= 0 && def.key !== "done") {
        const s = estimateOf(cells[est] ?? "");
        if (s !== null) { estimateS += s; estimated += 1; }
      }
      return { id: itemOfText(cells[0]), cells, state: def.tone };
    });
    tables.push({ key: def.key, title: def.title, columns, rows, tone: def.tone });
  }
  const counts = Object.fromEntries(SECTIONS.map((d) => [d.key, tables.find((t) => t.key === d.key)?.rows.length ?? 0])) as Record<BoardStage, number>;
  const summaryLine = sections.find((s) => s.heading.toLowerCase() === "summary")?.body ?? "";
  const asOf = summaryLine.match(/As of (\d{4}-\d{2}-\d{2})/)?.[1] ?? null;
  const claimed: Partial<Record<BoardStage, number>> = {};
  for (const m of summaryLine.matchAll(/(\d+)\s+(Done|Review|In progress|Next|Backlog|Blocked)/gi)) claimed[SUMMARY_WORDS[m[2].toLowerCase()]] = Number(m[1]);
  const mismatch = (Object.keys(claimed) as BoardStage[]).filter((k) => claimed[k] !== counts[k]).map((k) => `${k.replace("_", " ")}: summary ${claimed[k]}, rows ${counts[k]}`);
  const toComplete = counts.in_progress + counts.review + counts.next + counts.blocked;
  return {
    source: BOARD_FILE,
    owner: BOARD_OWNER,
    summary: {
      asOf,
      lastReviewed: text.match(/Last reviewed:\s*(\d{4}-\d{2}-\d{2})/)?.[1] ?? null,
      claimed,
      counts,
      mismatch,
      perimeter: toComplete + counts.backlog,
      toComplete,
      notScheduled: counts.backlog,
      total: toComplete + counts.backlog + counts.done,
      estimateS: estimated ? estimateS : null,
      unestimated: toComplete + counts.backlog - estimated,
    },
    tables,
    missing,
    error: null,
  };
}

// `## 2026-10-28 · AE-015 · CI — Done`, then `- **Changed:** …` bullets whose continuation lines are indented.
export function readStatusLog(): StatusEntry[] {
  const file = path.join(REPO_ROOT, LOG_FILE);
  if (!existsSync(file)) return [];
  const entries: StatusEntry[] = [];
  for (const block of readFileSync(file, "utf8").split(/^## /m).slice(1)) {
    const [head, ...body] = block.split("\n");
    const m = head.match(/^(\d{4}-\d{2}-\d{2})\s*·\s*(AE-\d{3,4})\s*·\s*(.+?)\s+—\s+(.+)$/);
    if (!m) continue;
    const fields: { label: string; text: string }[] = [];
    for (const line of body) {
      const f = line.match(/^- \*\*(.+?):\*\*\s*(.*)$/);
      if (f) fields.push({ label: f[1], text: f[2] });
      else if (/^\s{2,}\S/.test(line) && fields.length) fields[fields.length - 1].text += ` ${line.trim()}`;
    }
    entries.push({ date: m[1], id: m[2], title: m[3].trim(), stage: m[4].trim(), fields });
  }
  return entries;
}

// How far the board and the log lag the branch: item ids committed but missing from the board or the log, commits
// since the PMO started that carry no id, and uncommitted edits of either file.
export function readSync(boardText: string | null, log: StatusEntry[]): BoardSync {
  const base: BoardSync = { error: null, unrecorded: [], noLogEntry: [], untagged: [], boardDirty: false, logDirty: false, headItem: null, headSha: null, boardSha: null, boardAt: null };
  const out = tryGit(["log", "HEAD", "--no-merges", "--format=%h%x1f%cI%x1f%s"]);
  if (out === null) return { ...base, error: "git history not readable" };
  const commits = out.split("\n").filter(Boolean).map((l) => {
    const [sha, at, subject] = l.split("\x1f");
    return { sha, at: new Date(at).toISOString(), subject, item: itemOfSubject(subject) };
  });
  const started = tryGit(["log", "--diff-filter=A", "--format=%h", "--", BOARD_FILE])?.trim().split("\n").pop() || null;
  const startIdx = started ? commits.findIndex((c) => c.sha === started) : -1;
  const ids = [...new Set(commits.map((c) => c.item).filter((x): x is string => !!x))];
  const logged = new Set(log.map((e) => e.id));
  const board = (tryGit(["log", "-1", "--format=%h%x1f%cI", "--", BOARD_FILE]) ?? "").trim().split("\x1f");
  const head = commits.find((c) => c.item);
  return {
    ...base,
    unrecorded: ids.filter((id) => !boardText?.includes(id)),
    noLogEntry: ids.filter((id) => !logged.has(id)),
    untagged: startIdx >= 0 ? commits.slice(0, startIdx + 1).filter((c) => !c.item).map(({ sha, subject, at }) => ({ sha, subject, at })) : [],
    boardDirty: !!tryGit(["status", "--porcelain", "--", BOARD_FILE])?.trim(),
    logDirty: !!tryGit(["status", "--porcelain", "--", LOG_FILE])?.trim(),
    headItem: head?.item ?? null,
    headSha: head?.sha ?? null,
    boardSha: board[0] || null,
    boardAt: board[1] ? new Date(board[1]).toISOString() : null,
  };
}

export const boardText = () => {
  try {
    return readFileSync(path.join(REPO_ROOT, BOARD_FILE), "utf8");
  } catch {
    return null;
  }
};
