import "server-only";
import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import type { Repo, Worktree } from "./types";

// The repository the web app sits in (apps/web → ../..), read with plain git queries: never a write.
export const REPO_ROOT = path.resolve(process.cwd(), "../..");
const TIMEOUT_MS = 5000;

// GIT_OPTIONAL_LOCKS=0: `git status` would otherwise refresh .git/index under index.lock, so a poll could make an
// agent's commit fail ("Unable to create '.git/index.lock'") and the board would write to the repository.
const GIT_ENV = { ...process.env, GIT_OPTIONAL_LOCKS: "0" };

export function git(args: string[], cwd = REPO_ROOT): string {
  return execFileSync("git", args, { cwd, env: GIT_ENV, encoding: "utf8", timeout: TIMEOUT_MS, maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"] });
}
export function tryGit(args: string[], cwd = REPO_ROOT): string | null {
  try {
    return git(args, cwd);
  } catch {
    return null;
  }
}

// Work items are the PMO board's ids: `[AE-027] Subject` on a commit (the pflay-pmo-update rule), `AE-027` anywhere
// in the task an agent run was given.
const ITEM_SUBJECT = /\[(AE-\d{3,4})\]/;
const ITEM_REF = /\b(AE-\d{3,4})\b/;
export const itemOfSubject = (s: string | null | undefined) => s?.match(ITEM_SUBJECT)?.[1] ?? null;
export const itemOfText = (s: string | null | undefined) => s?.match(ITEM_REF)?.[1] ?? null;
export const titleOfSubject = (s: string) => s.replace(ITEM_SUBJECT, "").trim();

export const isoOfEpoch = (s: number) => new Date(s * 1000).toISOString();
export const epochOfIso = (iso: string) => Date.parse(iso) / 1000;

export interface Commit { sha: string; subject: string; body: string; at: number; item: string | null; added: number; deleted: number; files: string[] }

// Commits of `ref` (default every branch) since `since` (a git date), newest first, merges left out, with their
// message, line counts and files.
export function commits(since: string, ref = "--all"): Commit[] {
  const out = tryGit(["log", ref, "--no-merges", `--since=${since}`, "--format=%x1e%H%x1f%s%x1f%ct%x1f%b%x1f", "--numstat"]);
  if (!out) return [];
  return out.split("\x1e").slice(1).map((record) => {
    const [sha, subject, at, body, stat = ""] = record.split("\x1f");
    let added = 0, deleted = 0;
    const files: string[] = [];
    for (const line of stat.split("\n")) {
      const m = line.match(/^(\d+|-)\t(\d+|-)\t(.+)$/);
      if (!m) continue;
      added += m[1] === "-" ? 0 : Number(m[1]);
      deleted += m[2] === "-" ? 0 : Number(m[2]);
      files.push(m[3]);
    }
    return { sha, subject, body: body.trim(), at: Number(at), item: itemOfSubject(subject), added, deleted, files };
  });
}

export const shaSet = (ref: string) => new Set((tryGit(["rev-list", ref]) ?? "").split("\n").filter(Boolean));

// The branch's upstream (origin/master), or null when it has none.
export function upstream(): string | null {
  return tryGit(["rev-parse", "--abbrev-ref", "--symbolic-full-name", "@{u}"])?.trim() || null;
}

// When the upstream ref moved because of a push from this checkout (its reflog): PFLAY's go-lives, since a push is
// what runs CI on GitHub. Pushing is the owner's call (CLAUDE.md), so these are the owner's go-aheads.
export function pushes(up: string | null): { at: number; sha: string }[] {
  if (!up) return [];
  const out = tryGit(["reflog", "--date=unix", "--format=%H%x1f%gs%x1f%gd", `refs/remotes/${up}`]) ?? "";
  return out.split("\n").flatMap((line) => {
    const [sha, what, ref] = line.split("\x1f");
    const at = ref?.match(/@\{(\d+)\}/)?.[1];
    return what?.includes("push") && at ? [{ at: Number(at), sha }] : [];
  });
}

export function readRepo(): Repo {
  const up = upstream();
  const counts = up ? tryGit(["rev-list", "--left-right", "--count", `${up}...HEAD`])?.trim().split(/\s+/).map(Number) : null;
  const head = tryGit(["log", "-1", "--format=%h%x1f%s%x1f%cI"])?.trim().split("\x1f");
  const url = tryGit(["remote", "get-url", "origin"])?.trim() ?? null;
  return {
    name: path.basename(REPO_ROOT),
    remote: url ? url.replace(/^.*[:/]([^/]+\/[^/]+?)(\.git)?$/, "$1") : null,
    branch: tryGit(["rev-parse", "--abbrev-ref", "HEAD"])?.trim() ?? "HEAD",
    upstream: up,
    behind: counts?.[0] ?? 0,
    ahead: counts?.[1] ?? 0,
    dirty: (tryGit(["status", "--porcelain"]) ?? "").split("\n").filter(Boolean).length,
    head: head && head.length === 3 ? { sha: head[0], subject: head[1], at: new Date(head[2]).toISOString() } : null,
  };
}

// Path prefix → area, first match wins.
const AREAS: [string, string][] = [
  ["apps/web/", "web"], ["apps/ios/", "ios"], ["src/backend/", "backend"], ["backend/", "backend"], ["docs/", "docs"], ["PMO/", "pmo"],
  [".claude/", "agents"], ["agents/", "agents"], ["shared/", "contract"], ["infra/", "infra"],
];
export const areaOf = (file: string) => AREAS.find(([prefix]) => file.startsWith(prefix))?.[1] ?? "other";

// Agent worktrees (Agent tool isolation): WORKING with uncommitted changes, READY with commits the main branch does
// not have yet (compared by patch, so a cherry-picked commit counts as merged), else IDLE. WORKING first.
export function readWorktrees(): Worktree[] {
  const out = tryGit(["worktree", "list", "--porcelain"]);
  if (!out) return [];
  const entries = out.trim().split("\n\n").map((record) => {
    const e: Record<string, string> = {};
    for (const line of record.split("\n")) {
      const i = line.indexOf(" ");
      e[i < 0 ? line : line.slice(0, i)] = i < 0 ? "true" : line.slice(i + 1);
    }
    return e;
  }).filter((e) => e.worktree);
  if (entries.length < 2) return [];
  const base = entries[0].branch?.replace("refs/heads/", "") || "HEAD";
  const trees: Worktree[] = [];
  for (const e of entries.slice(1)) {
    const dir = e.worktree;
    if (!existsSync(dir)) continue;
    const ref = e.branch?.replace("refs/heads/", "") || e.HEAD;
    const dirty = (tryGit(["status", "--porcelain", "--untracked-files=all"], dir) ?? "").split("\n").filter(Boolean).map((l) => l.slice(3).split(" -> ").pop()!);
    const unmerged = (tryGit(["cherry", base, ref]) ?? "").split("\n").filter((l) => l.startsWith("+"));
    const changed = (tryGit(["diff", "--name-only", `${base}...${ref}`]) ?? "").split("\n").filter(Boolean);
    const [subject = "", at = ""] = (tryGit(["log", "-1", "--format=%s%x1f%cI"], dir) ?? "").trim().split("\x1f");
    const mtimes = dirty.map((f) => path.join(dir, f)).filter(existsSync).map((f) => statSync(f).mtimeMs);
    trees.push({
      name: path.basename(dir),
      path: path.relative(REPO_ROOT, dir) || dir,
      branch: ref,
      state: dirty.length ? "WORKING" : unmerged.length ? "READY" : "IDLE",
      item: unmerged.length ? itemOfSubject(subject) ?? itemOfText(ref) : itemOfText(ref),
      commitsUnmerged: unmerged.length,
      changedFiles: dirty.length,
      areas: [...new Set([...dirty, ...changed].map(areaOf))].sort(),
      lastActivity: mtimes.length ? new Date(Math.max(...mtimes)).toISOString() : at ? new Date(at).toISOString() : null,
      locked: "locked" in e,
    });
  }
  const order = { WORKING: 0, READY: 1, IDLE: 2 };
  return trees.sort((a, b) => order[a.state] - order[b.state] || (b.lastActivity ?? "").localeCompare(a.lastActivity ?? ""));
}
