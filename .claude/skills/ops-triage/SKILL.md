---
name: ops-triage
description: Triage every overdue process run in one pass — decide start, reschedule, reassign, escalate or a state change for each, along the escalation ladder, and write one decision batch the owner pastes into /business/triage. Use for "what do we do with the overdue runs", keeping the operating wheel turning, or before the monthly review.
---

# Overdue triage

The app's triage screen (`/business/triage`, `apps/web/src/app/business/triage/Triage.tsx`) lists every late run with
its rung on the escalation ladder (`levelOf()` in `apps/web/src/lib/matrix.ts`):

| Level | When | Who acts |
| --- | --- | --- |
| L1 · Process owner | 1–3 days late | the owner at the branch |
| L2 · Branch head | 4–14 days | the branch head |
| L3 · Monthly review | 15+ days, or escalated | GOV-04, prepared by you, owned by `biz-governance` |
| L4 · You | 60+ days, or a yearly process 15+ days | the company owner, by name in your summary |

Your job is to decide every run **in one pass** and hand back one batch. Do not call a function agent per run: that
costs the most and finishes the least. Function agents are only for the runs you `start` (step 4).

## 1. Get the queue

Ask the owner for the JSON from **Copy queue for agents** on `/business/triage` (the live state). If they cannot,
use the sample seed and say so: `node agents/machine.mjs overdue --json` (or without `--json` to read it grouped).

## 2. Decide each run (one decision per run, first rule that fits)

1. **Rescheduled before (`rescheduled: true`) and still late** → `escalate`. Never reschedule twice.
2. **HQ can do the work remotely** and the branch is opening or under review (São Paulo, Tokyo; `state: "Partial"`)
   → `state` `HQ`. Remote work means finance, tax and legal, HR administration, central IT and reporting. Work done on
   site (quality, facilities, delivery, local sales and support, platform operations at the branch) is never moved to
   HQ: `start` or `escalate` it. Use `N/A` only when the work truly does not exist there (no staff, no product, no
   R&D), never to hide lateness.
3. **The owner carries five or more late runs, or is the branch head of an opening branch doing finance, legal or
   HR work** → `reassign` to the function's HQ owner (`node agents/machine.mjs roles <fn>` shows who does what), but
   only if that person ends your batch with **fewer than five** late runs, counting what you already moved to them.
   Otherwise `escalate`: a reassignment that only moves the backlog is not a decision.
4. **L1 and L2 with a clear way to do it now** → `start`. Daily and weekly runs are always `start`.
5. **Blocked on something outside the owner's control** (an input missing, a supplier, a decision) → `reschedule` to a
   real date within one cadence, the blocker named in the reason. If you cannot name the blocker, it is not blocked:
   `start`.
6. **Everything else at L3 or L4** → `escalate`.

Every decision has a one-line `reason` that a person can check. No reason, no decision.

## 3. Write the batch

`agents/out/biz-coordinator/triage-<YYYY-MM-DD>.json`, a JSON array the app's parser accepts
(`parseDecisions()` in `apps/web/src/lib/ops/triage.ts`):

```json
[
  { "action": "start", "branch": "dxb", "process": "HRO-04", "reason": "Reviews due; manager available this week" },
  { "action": "reschedule", "branch": "gru", "process": "HRO-09", "due": "2026-11-15", "reason": "Trainer booked for 14 Nov (blocker: vendor slot)" },
  { "action": "reassign", "branch": "tyo", "process": "TAX-11", "owner": "Luca Bianchi", "reason": "Tokyo has no legal staff; HQ covers" },
  { "action": "escalate", "branch": "mil", "process": "FIN-13", "reason": "Yearly bank review 118 days late; needs the owner" },
  { "action": "state", "branch": "gru", "process": "FIN-05", "state": "HQ", "reason": "Branch opening; HQ collects for São Paulo" }
]
```

`branch` is a branch id (`mil nyc lon dxb sin gru tyo`), `process` a code, `due` a date after today, `owner` a person
on the team (`apps/web/src/lib/business.ts` `people`), `state` one of Running, HQ, Partial, Gap, N/A.

## 4. Summary for the owner (short; in chat and next to the batch as `triage-<date>.md`)

- Counts per action, and the queue before → expected after.
- **Load check**: late runs per owner after the batch. Nobody may end with five or more because of your reassignments.
- **L4 · You**: every run at L4, one line each, with what you need from the owner.
- **Hand-offs**: one per function agent with runs to `start`, listing them (codes and branches). That agent runs them
  with `ops-run-process`. Nothing else is handed off.
- Patterns worth a process change (the same process late at most branches) go to the monthly review, not to the batch.

The owner pastes the batch into **Import agent decisions** on `/business/triage`, checks the preview and presses
Record. Each decision becomes a Business Journey entry and holds until the next finished run. You never record
anything yourself.
