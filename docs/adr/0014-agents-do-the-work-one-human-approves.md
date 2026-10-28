# 0014. Agents do the work; one named human approves; two for money and signatures

Status: Accepted
Date: 2026-10-08
Amends: [0010](0010-ai-agent-team.md) (what business agents do), [0011](0011-overdue-triage-and-agent-decision-batches.md) (approvals beside triage)

## Context
The owner asked to set the machine up so that agents do as much as possible and, for each piece of work, one human
approves. A step's words say what kind of work it is: of the 759 designed steps, most are preparation (reconcile,
draft, compute, record), some are decisions, a few move money or bind the company with a signature, and a few need a
person on site or face to face. Approving everything in one tier makes the approval a rubber stamp; agents paying or
signing breaks the project's rule that payment never touches PFLAY.

## Decision
- **Every step has a mode** (`StepMode` in `lib/ops/types.ts`): `agent` (the function's agent does it, a person
  spot-checks a sample), `approve` (the agent prepares it, one named person approves), `two-person` (money or a
  signature: two different people approve, then a person pays or signs) and `human` (a person does it, the agent
  prepares the brief). `modeOf()` in `lib/ops/modes.ts` decides from the step's words; a step overrides it with
  `mode:` in its `s()` builder reference where the words mislead (62 today). `check:ops` enforces that every step
  whose title starts by paying, settling, refunding, signing or transferring is `two-person`.
- **One named person per step** (`approversFor()`): the holder of the step's role at the branch (HQ for central
  processes), else the process owner there; for `two-person` a second, independent person (finance for money, the
  owner for signatures, the COO when the first is already that person).
- **Approvals are journal entries**: `approval-request` (with `approval: { id, mode, approvers, agent }`) and
  `approval` (with `by` and `ok`). `opsView().pending` holds each request until every approver has approved, one
  rejects, or the run closes. The store's `agentRun()` records the agent steps, requests the approvals and leaves
  human steps; `decideApproval()` ticks the step once all approvers agree; an agent run closes itself, done, when
  every step is done and nothing waits.
- **One desk per person**, `/business/desk` (first named `/business/approvals`, which now redirects): only that person's approvals, steps, late runs and what is coming, the agents' work in a separate tab, with each person's monthly load (each step's mode × the process
  cadence × the branches that run it, on the sample seed; `lib/ops/load.ts`).
- **Agent skills**: `ops-approval` (the approval package: what was done, evidence, controls checked, what approving
  or rejecting does; never pay, sign, file or send) for every business agent, and one skill per operation
  (`op-adm`, `op-fmg`, `op-del`, `op-its`, `op-sal`, `op-sup`, `op-prt`) for every function agent with processes in
  it. `agents/check.mjs` enforces both. `agents/machine.mjs modes` shows the modes and named approvers.

## Consequences
- On the sample: 79% of steps are agent work, 14% one approver, 3% two-person, 4% human.
- In the app, "Agent run" simulates the agent's part; the real agents (Claude Code subagents) still cannot write to
  the Business Journey (0010): they write approval packages that the named person reads before approving in the app.
  When the Business machine gets a backend (its own ADR on where company data lives), agents post approval requests
  to it instead.
- Payment and signatures stay with people by construction; PFLAY still never moves money.
