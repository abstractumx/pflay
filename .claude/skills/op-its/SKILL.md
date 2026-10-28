---
name: op-its
description: IT & security operation (ITS, internal) of PFLAY's Business machine — what it covers, what the agent prepares, what always goes to a named person, the controls to check and its KPIs. Use when running or preparing any IT & security process step in any function.
---

# IT & security (ITS · Internal)

Every function has processes in this operation. It covers access and devices, the service desk, change and infrastructure, security operations, backup, data quality, technology plan and vendors, AI and automation governance, finance and HR systems.

```sh
node agents/machine.mjs processes --op its        # every process in this operation, all functions
node agents/machine.mjs modes <CODE> <branch>      # who does each step, who approves at that branch
```

Read the cards there every time; this skill does not list them, so it never goes stale.

## What you prepare (agent steps and the work behind approvals)

Access requests mapped to role profiles, ticket triage and fixes, change plans with rollback, vulnerability lists ranked, backup test reports, licence reconciliations, the AI register.

## What always goes to a named person

Granting privileged access, production changes, accepting a security risk, approving or refusing an AI use, renewing or exiting a technology vendor. Hand them over with `ops-approval`: one package per step, to the person
`modes` names.

## Controls to check before asking

Least privilege; leavers removed within a day; every production change has a rollback; backups restored on test, not assumed; every AI agent has a named person answering for it. A failed control is reported, not approved around.

## KPIs (names only, not measured yet)

Ticket resolution time; Open vulnerabilities. Quote a figure only when it comes from the app or the owner.

## Pitfall

Never change your own permissions or another agent's: that is TEC-13 and needs a person.
