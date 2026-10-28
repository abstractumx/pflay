---
name: op-sup
description: Customer support operation (SUP, external) of PFLAY's Business machine — what it covers, what the agent prepares, what always goes to a named person, the controls to check and its KPIs. Use when running or preparing any Customer support process step in any function.
---

# Customer support (SUP · External)

Every function has processes in this operation. It covers client onboarding, support and inquiries, account management and renewals, feedback and NPS, complaints, client credit, executive escalations, platform operations.

```sh
node agents/machine.mjs processes --op sup        # every process in this operation, all functions
node agents/machine.mjs modes <CODE> <branch>      # who does each step, who approves at that branch
```

Read the cards there every time; this skill does not list them, so it never goes stale.

## What you prepare (agent steps and the work behind approvals)

Ticket answers drafted from the knowledge base, renewal packs, NPS analysis, complaint logs and pattern reports, credit checks.

## What always goes to a named person

Answers to complaints, refunds and credits (two-person if money moves), escalations to the owner, closing a key account. Hand them over with `ops-approval`: one package per step, to the person
`modes` names.

## Controls to check before asking

Every complaint logged; answers reviewed before sending; personal data shared only with the client it belongs to; refunds within authority. A failed control is reported, not approved around.

## KPIs (names only, not measured yet)

KPI-007 NPS; KPI-006 Churn rate. Quote a figure only when it comes from the app or the owner.

## Pitfall

Calling a detractor back or welcoming a client is human: prepare the history and the script.
