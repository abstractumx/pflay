---
name: ops-monthly-review
description: Prepare the monthly operations review (GOV-04) and the month's close of the operating wheel — what is due, overdue, deviating or uncovered across functions and branches, and the actions to take. Use for "where do we stand", the monthly review pack, or deciding which agent acts next.
---

# Monthly operations review

GOV-04 (`node agents/machine.mjs process GOV-04`) looks at the whole wheel each month and turns gaps, overdue runs,
deviations and off-target KPIs into actions. Owner: Owner · CEO. SLA: within 10 days of month end.

## What the app shows (read it, do not recompute it differently)

The wheel's seven stages are computed in `apps/web/src/lib/ops/wheel.ts` from the plan, budgets and the Business
Journey (`opsView()` in `lib/matrix.ts`):

| Stage | Figure | Screen |
| --- | --- | --- |
| Plan | open quarter items, at risk, budgets > 90 % | `/business/plan` |
| Schedule | runs due in 14 days, overdue | `/business/operations` |
| Run | runs in progress, done this quarter | `/business/operations` |
| Record | journal entries today | `/business/journey` |
| Measure | runs on time, coverage, deviations | `/business/matrix` |
| Review | days since the last review | `/business/processes/ops-review` |
| Archive | last archived month | `/business` |

The state lives in the browser, so ask the owner for the figures on the Business overview (or a screenshot), or work
from the sample seeds in `lib/matrix.ts` and say that you did.

## The pack

Write it to `agents/out/<your-id>/review-<yyyy-mm>.md`:

1. **Wheel**: the seven figures, and the first stage with an alert (that is where work starts).
2. **Gaps**: processes in state Gap per branch, by function → agent.
3. **Overdue and deviations**: process, branch, how late or what went wrong, owner role, agent.
4. **KPIs off target**: only those with a figure; others listed as "not measured yet".
5. **Actions**: each with an owner role, the agent that prepares it, a due date, and where it lands (quarter plan item,
   process state change, decision for the board → `decision.needed` to GOV-02).
6. **Archive**: if last month has ended and is not archived, propose `archivePeriod()` for the owner.

End with the journal entries to record (as in `ops-run-process`) and one hand-off per agent with work.
