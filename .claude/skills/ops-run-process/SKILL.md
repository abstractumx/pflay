---
name: ops-run-process
description: Run one Business process round the operating wheel (Plan → Schedule → Run → Record → Measure → Review → Archive) for a branch — read its card and steps from the machine, prepare inputs, work the steps, and end with the journal entries for the owner to record. Use when a business agent is asked to run, prepare, check or close a process (e.g. "run FIN-04 for Milan", "invoice the accepted milestone").
---

# Run a process

The machine defines every process the same way (ADR 0009): a card (trigger, purpose, inputs, outputs, owner role,
SLA, metric, KPIs, controls) and at least four role-assigned steps. You never invent a step, owner or SLA: read them.

## 1. Find the process

```sh
node agents/machine.mjs processes <fn>      # your function's cards
node agents/machine.mjs process <CODE|id>   # one card and its steps
```

If the request does not name one, pick the process whose purpose and trigger fit and say which you chose and why. If
no process fits, stop: say so and suggest the owner adds one (that is engineering work, `aether-ops-design`).
If the process belongs to another function, hand it off (`ops-handoff`) instead of running it.

## 2. Plan and Schedule

- **Branch**: which branch runs it. A `central` process runs at HQ. Process state at a branch is one of Running, HQ,
  Partial, Gap, N/A (`procStates` in `apps/web/src/lib/matrix.ts`); a Gap or N/A is not run, say so.
- **Trigger**: the cadence, or the event in `Starts on` that fired. Name the event and where it came from.
- **Due date**: from the SLA. If it is already late, say by how much.
- **Inputs**: list each card input and whether you have it. Missing inputs are asked for, not assumed.

## 3. Run

Work the steps in order. For each one: who does it (the step's role), what you did or prepared, and its screen
(`href`) if any. Use your other skills: `ops-knowledge` for the playbook that explains it, `ops-fill-template` for a
document, `ops-calculator` for a figure. Save documents as drafts in `agents/out/<your-id>/`.

A step that needs a human (sign, pay, file, send, approve) is prepared, never done: write what the owner must do.

## 4. Record, Measure, Review

- **Controls**: check each control on the card and say pass, fail or not checkable yet.
- **Metric and KPIs**: give the value if you can compute it, else what is needed to compute it. Never make one up.
- **Outcome**: `done`, or `deviation` with a one-line reason (a control failed, SLA missed, step skipped).
- **Emits**: for each event on the card, the next process and agent (`node agents/machine.mjs events <fn>`), handed
  off with `ops-handoff`.

## 5. End with the journal entries

Agents cannot write to the Business Journey yet (charter §6). Finish with this block so the owner can record it in the
app (`/business/processes/<id>`, `/business/operations`); the store calls it maps to are in
`apps/web/src/lib/businessStore.tsx`:

```
To record — <CODE> <title> · <branch> · <period>
- startRun(<branch>, <process id>)
- checkStep: 1 <title> · 2 <title> · …
- finishRun: done | deviation — <reason>
- setProcState(<branch>, <process id>, <state>) — only if the state should change, with why
- Hand-offs: <event> → <CODE> (<agent>)
```

Runs started in an archived month are frozen: if the period is archived, say so and do not propose entries for it.
