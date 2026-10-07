# 0011. Overdue triage on the Business Journey, and agent decisions recorded in batch by the owner

Status: Accepted
Date: 2026-10-08
Amends: [0010](0010-ai-agent-team.md) (how business agents' output reaches the Business Journey)

## Context
The operating wheel showed overdue runs (58 in the sample) in seven places but offered only two ways out: run the
process, or declare it not applicable. There was no way to postpone with a reason, change who answers for it, or
send it up, so late work either stayed red or was hidden. The business agents (0010) cannot write to the Business
Journey, and asking one agent per late run would cost the most tokens and finish the least.

## Decision
- **Triage is journal entries.** Three new `OpEntry` events: `reschedule` (with `due`), `reassign` (with `owner`)
  and `escalate`. `opsView()` holds each per branch × process until the next finished run there, which clears all
  three. `runInfo()` uses a rescheduled due date and marks it; `ownerAt()` uses a reassigned owner. Nothing is held
  outside the Business Journey (0004, 0008).
- **One escalation ladder** (`levelOf()` in `lib/matrix.ts`): L1 process owner 1–3 days late, L2 branch head 4–14,
  L3 monthly review 15+ or escalated, L4 the company owner 60+ or a yearly process 15+.
- **One screen**, `/business/triage`: the queue latest first, each run with Run now, Reschedule, Reassign, Escalate,
  HQ runs it and Not applicable, every decision with a required reason; bulk reschedule (+7 days) and escalate. The
  wheel's Measure counts reschedules and Review counts escalations, so a postponed run stays visible.
- **Agents decide in one pass; the owner records.** The screen copies the live queue as JSON; `biz-coordinator`
  (skill `ops-triage`) answers with one decision per run; the owner pastes the batch back, every row is checked
  against the machine (`parseDecisions()`), and nothing is written until the owner presses Record. Function agents
  are called only for the runs to start.

## Consequences
- The 0010 rule holds: agents still never write to the Business Journey; the owner records, now a whole batch at once.
- `npm run check:wheel` tests every branch × process, runs, triage decisions, the ladder and batch parsing.
- When the Business machine gets a backend, the same batch format can be posted to it with the owner's approval; that
  change supersedes the paste step, not the rule.
