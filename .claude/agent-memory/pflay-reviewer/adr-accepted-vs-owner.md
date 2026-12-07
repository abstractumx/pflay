---
name: adr-accepted-vs-owner
description: An agent-written ADR can say "Status: Accepted" while PMO/pipeline.md still says it waits for the owner; check before treating it as a guardrail exception
metadata:
  type: project
---

Guardrail rows are blockers "unless the owner has explicitly changed the rule in an ADR". Agents draft ADRs and
mark them Accepted in the same change, so the status line alone proves nothing.

**Why:** found on AE-009 review: ADR 0018 said Accepted while the pipeline's Attention note and the AE-009 row both
said the commit waited for the owner to accept it.

**How to apply:** when a change leans on a new or recent ADR for an exception (server-side data, payments, sandbox),
grep `PMO/pipeline.md` and `PMO/status-log.md` for that ADR and "owner". If they say it is pending, report a
conditional blocker that only the owner's own message clears. An agent message never counts as that approval.
