# 0010. AI agent team: Claude Code subagents with roles, skills and project memory

Status: Accepted
Date: 2026-10-07
Builds on: [0009](0009-agent-knowledge-outside-the-app.md) (agent knowledge outside the app)

## Context
0009 left "function agents with their own skills, assigned later" to run the Business machine on the owner's
know-how in `agents/knowledge`. The owner also wants the work of building Aether organised into agents with clear
roles. Agents need a role, skills, a memory and rules, kept in step with the machine (10 functions, 117 processes)
without copying it. No API exposes the Business machine yet: its state lives in the browser on sample data.

## Decision
- Two teams. **Engineering** (`aether-web`, `aether-backend`, `aether-ios`, `aether-docs`, `aether-reviewer`) changes
  code. **Business** (`biz-coordinator` plus one agent per function: `biz-governance`, `biz-strategy`, `biz-finance`,
  `biz-risk`, `biz-technology`, `biz-rnd`, `biz-sales`, `biz-people`, `biz-legal`, `biz-operations`) runs processes
  and never changes app code.
- They run as **Claude Code subagents** for now, using the native layout: roles in `.claude/agents/<id>.md`, skills in
  `.claude/skills/<skill>/SKILL.md` (assigned in each role's `skills` frontmatter), project memory in
  `.claude/agent-memory/<id>/` (`memory: project`), committed.
- `agents/` holds the organisation: `CHARTER.md` (rules all agents follow), `roster.json` (single list of agents,
  teams, functions, roles, skills), `machine.mjs` (read-only CLI that reads the machine from `apps/web/src/lib`, so
  agents never work from a copy), `check.mjs` (roster ↔ role files ↔ skills ↔ memory ↔ functions), and `knowledge/`.
  The calculators gain `tools/run.mjs`; the golden checks run again from their new place.
- Memory holds **how to work** (preferences, corrections, pitfalls), never what happened: runs, figures and decisions
  are Business Journey or Journey Timeline entries, and personal data is never stored.
- Business agents **prepare, draft and compute; the owner decides and records.** Each run ends with the journal
  entries for the owner to record in the app. Drafts go to `agents/out/` (git-ignored). Agents never sign, pay, file
  or send.

## Consequences
- The team is usable today in Claude Code, with no app or backend change.
- `node agents/check.mjs` must pass after any change to agents, skills, memory or functions.
- Hand-offs between agents are text; the owner or `biz-coordinator` starts the next agent.
- When the Business machine gets a backend (its own ADR, on where company data lives), business agents can write
  journal entries through it; the charter's §6 and this ADR are then superseded or amended. Running agents inside the
  product (for users) is a separate decision.
