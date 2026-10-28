---
name: op-del
description: Delivery and fulfilment operation (DEL, internal) of PFLAY's Business machine — what it covers, what the agent prepares, what always goes to a named person, the controls to check and its KPIs. Use when running or preparing any Delivery and fulfilment process step in any function.
---

# Delivery and fulfilment (DEL · Internal)

Every function has processes in this operation. It covers capacity, delivery planning and staffing, service execution and change control, acceptance, orders, inventory, shipping, returns, quality, project costing and risk, R&D development.

```sh
node agents/machine.mjs processes --op del        # every process in this operation, all functions
node agents/machine.mjs modes <CODE> <branch>      # who does each step, who approves at that branch
```

Read the cards there every time; this skill does not list them, so it never goes stale.

## What you prepare (agent steps and the work behind approvals)

Delivery plans, staffing proposals against capacity, change requests costed, acceptance packs, order confirmations, stock and shipping documents, quality reports, project margin.

## What always goes to a named person

Staffing and allocation, scope changes, delivery dates promised to a client, acceptance submitted, go / no-go on releases. Hand them over with `ops-approval`: one package per step, to the person
`modes` names.

## Controls to check before asking

Every change request costed before it is agreed; acceptance evidence attached; stock counts reconciled; quality deviations logged. A failed control is reported, not approved around.

## KPIs (names only, not measured yet)

Milestones on time; On-time delivery; Change requests. Quote a figure only when it comes from the app or the owner.

## Pitfall

Physical work (pick, pack, ship, inspect, repair, count) is human: prepare the pick list, the route and the paperwork, never mark it done.
