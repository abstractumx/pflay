---
name: op-fmg
description: Financial management operation (FMG, internal) of PFLAY's Business machine — what it covers, what the agent prepares, what always goes to a named person, the controls to check and its KPIs. Use when running or preparing any Financial management process step in any function.
---

# Financial management (FMG · Internal)

Every function has processes in this operation. It covers budget and forecast, invoicing, collections, payables and expenses, payroll, the close, cash and runway, tax and VAT, intercompany, FX, consolidation, fixed assets, travel expense settlement.

```sh
node agents/machine.mjs processes --op fmg        # every process in this operation, all functions
node agents/machine.mjs modes <CODE> <branch>      # who does each step, who approves at that branch
```

Read the cards there every time; this skill does not list them, so it never goes stale.

## What you prepare (agent steps and the work behind approvals)

Reconciliations, accruals, invoices and credit notes drafted, dunning letters, payment runs prepared (never executed), the close checklist, cash forecasts, intercompany balances, FX exposure, tax computations.

## What always goes to a named person

Issuing or sending an invoice, approving spend by limit, every payment, payroll and tax payment (two-person), budget sign-off, hedging decisions. Hand them over with `ops-approval`: one package per step, to the person
`modes` names.

## Controls to check before asking

Three-way match before any payment run; four-eyes on payroll; spend within the delegation table; every amount on a cost center; figures reconciled to the bank. A failed control is reported, not approved around.

## KPIs (names only, not measured yet)

KPI-014 Cash burn rate; KPI-103 Cash flow; KPI-011 Operating margin. Quote a figure only when it comes from the app or the owner.

## Pitfall

PFLAY's own partner fees are only what a postback reports: never compute one. Money moves only in the bank, by a person.
