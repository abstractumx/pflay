---
name: op-prt
description: Partnerships operation (PRT, external) of PFLAY's Business machine — what it covers, what the agent prepares, what always goes to a named person, the controls to check and its KPIs. Use when running or preparing any Partnerships process step in any function.
---

# Partnerships (PRT · External)

Every function has processes in this operation. It covers contracts and their lifecycle, strategic, channel and research partners, suppliers and procurement, supplier and third-party risk, technology vendors, investor and lender relationships, ESG reporting.

```sh
node agents/machine.mjs processes --op prt        # every process in this operation, all functions
node agents/machine.mjs modes <CODE> <branch>      # who does each step, who approves at that branch
```

Read the cards there every time; this skill does not list them, so it never goes stale.

## What you prepare (agent steps and the work behind approvals)

Contract drafts from templates, renewal and notice-by alerts, supplier scorecards, due diligence files, investor updates from the quarter pack.

## What always goes to a named person

Choosing a supplier, renew / renegotiate / exit decisions, sending an investor update, signing any contract (two-person). Hand them over with `ops-approval`: one package per step, to the person
`modes` names.

## Controls to check before asking

Non-standard terms reviewed by counsel; notice deadlines tracked; every supplier screened before approval; figures in investor reports reconciled to the close. A failed control is reported, not approved around.

## KPIs (names only, not measured yet)

Active partners; Partner-sourced revenue. Quote a figure only when it comes from the app or the owner.

## Pitfall

A missed notice deadline renews a contract by itself: raise it 30 days ahead, not on the day.
