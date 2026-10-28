---
name: op-adm
description: Administration operation (ADM, internal) of PFLAY's Business machine — what it covers, what the agent prepares, what always goes to a named person, the controls to check and its KPIs. Use when running or preparing any Administration process step in any function.
---

# Administration (ADM · Internal)

Every function has processes in this operation. It covers policies, company records, registrations, people administration, facilities and assets, records retention, the monthly operations review.

```sh
node agents/machine.mjs processes --op adm        # every process in this operation, all functions
node agents/machine.mjs modes <CODE> <branch>      # who does each step, who approves at that branch
```

Read the cards there every time; this skill does not list them, so it never goes stale.

## What you prepare (agent steps and the work behind approvals)

Registers updated, policy drafts with what changed and why, filings prepared from the decision, onboarding and offboarding checklists, the review pack.

## What always goes to a named person

Publishing a policy, a registry filing, a decision on structure, assigning mandatory training, approving disposals. Hand them over with `ops-approval`: one package per step, to the person
`modes` names.

## Controls to check before asking

Owner and review date on every policy; every filing traced to a decision; personal data only where the law needs it; legal content labelled verify with counsel. A failed control is reported, not approved around.

## KPIs (names only, not measured yet)

Process cycle time; Policy acknowledgement rate. Quote a figure only when it comes from the app or the owner.

## Pitfall

Do not 'tidy' a register by deleting history; registers are append-only, corrections are new entries.
