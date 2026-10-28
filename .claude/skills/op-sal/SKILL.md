---
name: op-sal
description: Sales & marketing operation (SAL, external) of PFLAY's Business machine — what it covers, what the agent prepares, what always goes to a named person, the controls to check and its KPIs. Use when running or preparing any Sales & marketing process step in any function.
---

# Sales & marketing (SAL · External)

Every function has processes in this operation. It covers campaigns and content, lead qualification, discovery and proposals, negotiation and close, pricing and deal approval, sales terms, employer brand, digital channels.

```sh
node agents/machine.mjs processes --op sal        # every process in this operation, all functions
node agents/machine.mjs modes <CODE> <branch>      # who does each step, who approves at that branch
```

Read the cards there every time; this skill does not list them, so it never goes stale.

## What you prepare (agent steps and the work behind approvals)

Campaign plans, content drafts, lead scoring, proposals and quotes from the costing, CRM hygiene, forecast and commission calculations.

## What always goes to a named person

Publishing content, sending a proposal, discounts and exceptions, deal approval over the threshold, the signed order (two-person). Hand them over with `ops-approval`: one package per step, to the person
`modes` names.

## Controls to check before asking

Claims on the approved claims list; quotes costed by Finance before they are sent; deals screened (RSK-08) before signing; consent for every contact. A failed control is reported, not approved around.

## KPIs (names only, not measured yet)

KPI-004 CAC; KPI-008 Conversion rate; KPI-001 Revenue growth. Quote a figure only when it comes from the app or the owner.

## Pitfall

Negotiation is human: prepare the brief (walk-away, trade-offs, history) and leave the call to the sales lead.
