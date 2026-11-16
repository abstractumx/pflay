# 0017. Development sector: a local board read live from git, the PMO and Claude Code's records

Status: Accepted
Date: 2026-11-16

## Context
The owner wanted to follow how PFLAY itself is built the way the trading bot project does on its Development page:
every work item on the CI/CD loop with its timings, the agents at work and their record, the project board, each
implementation's status update, what the agents remember and what the work cost. In PFLAY that state already exists,
but in four places: git (commits `[AE-###] …`, the upstream and its push reflog, worktrees), the PMO board and status
log (`PMO/`), the agent team (`.claude/agents`, `agents/roster.json`, `.claude/agent-memory`, the owner's
`~/.claude/agents`) and Claude Code's own records of every session and subagent run (`~/.claude/projects`). The web
app had no server code that read the repository or the owner's home folder, and every route prerendered as static.

## Decision
- **A new sector, Development (SEC-07, `/development`; Profile moves to 08)**, shown in both views, with seven pages:
  Funnel, DevOps players, Agents at work, Project board, Status log, Agent memory, Budget, and a development status
  bar on top of each. The pages are static shells; their data comes from one client poll every 15 s
  (`lib/dev/useDevBoard.ts`) shared by the pages, the bar and the nav details.
- **One route handler, `GET /api/dev/board`**, builds the whole payload on the server (`lib/dev/*.ts`, `server-only`):
  read-only `git` queries, the PMO markdown parsed as tables, agent frontmatter and memory indexes, and the session and
  subagent transcripts read incrementally (tokens counted once per message id). It caches the build for 15 s.
- **It is a local development tool.** It answers only under `next dev` or with `PFLAY_DEVBOARD=1`; a production build
  without the flag returns 404 and reads nothing (the route awaits `connection()`, so no build can prerender it).
  Only numbers and an agent run's task line leave the transcripts, never their text. It writes nothing anywhere: git
  runs with `GIT_OPTIONAL_LOCKS=0`, so `git status` never takes `index.lock` and a poll cannot make a commit fail.
- **Work items are the PMO's ids.** A commit belongs to an item by `[AE-###]` in its subject, a defined agent's run
  by `AE-###` in its task only, a Claude Code built-in helper's run (Explore, Plan…) without one by the item its
  session commits next, and a slice of an interactive session (everything since that session's previous item commit)
  by the item commit that closes it. The stages map PFLAY's flow:
  Ship = committed on main and waiting for the owner's push; Operate = pushed (CI runs on GitHub); go-lives are the
  pushes read from the upstream's reflog.
- **Costs are estimates at Claude API list prices**, priced per API response by model (table dated in
  `lib/dev/claude.ts`), labelled as such everywhere; never a bill. The window is 30 days, the default time Claude
  Code keeps transcripts.

## Consequences
- The Development pages need the dev server (or the flag) to show data; elsewhere they say why they are empty.
- The page knows only what the records hold: work without an item id counts as "not tied to an item", and ETD / EBD
  stay blank until the board gets an Estimate column. Nothing is guessed.
- The list prices must be updated by hand when they change (one table in `lib/dev/claude.ts`).
- Adding a stage or an agent station is a change to `lib/dev/funnel.ts` (`STATION`) or `lib/dev/roster.ts`
  (`DEVOPS_STAGES`); new project agents appear by themselves from `.claude/agents`.
