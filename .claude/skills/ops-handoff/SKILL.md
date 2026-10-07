---
name: ops-handoff
description: Hand work from one business function agent to another along the machine's event wiring (a process `emits` an event, other processes start `on` it). Use when a run finishes and emits events, when a request belongs to another function, or when a process needs another function's output.
---

# Hand off work

The machine wires processes with events: a process `emits` (e.g. `invoice.issued`) when a run is done, may `raise`
exceptions (e.g. `deal.lost`, `incident.raised`) picked when the run closes, and others start `on` them. In the app,
closing a run fires these events and starts a run of every listening process (one hop per closed run). Every event
reaches a process or is an outcome that ends the flow (`npm run check:ops`). The wiring was set with the owner (ADR
0009): follow it, never extend it without the owner.

```sh
node agents/machine.mjs events [fn]     # each event: from which process (agent), to which processes (agents)
node agents/machine.mjs functions       # function → agent
```

## Write a hand-off

One block per receiving process, so the coordinator or the owner can pass it on as is:

```
Hand-off → <agent id> · <CODE> <title>
Event: <event> (from <CODE> at <branch>, <date>)
What is ready: <outputs, with paths to drafts in agents/out/>
What they need to do: <the receiving process's first step>
Due: <from the receiving card's SLA>
```

- An event with no receiver is an outcome: record it in the run's journal entry, no hand-off.
- A request that is another function's work: one hand-off to that agent, then stop. Do not do part of it.
- When the receiver is you, carry on with `ops-run-process`.
- Agents do not call each other yet: the hand-off is text. The owner (or `biz-coordinator`) starts the next agent.
