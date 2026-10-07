---
name: ops-fill-template
description: Fill one of the owner's document templates (agents/knowledge/business/<fn>/templates.json) into a draft in agents/out/<agent-id>/ — contracts, forms, letters, policies, proposals. Use when a process step needs a document drafted.
---

# Fill a template

1. **Pick the template**: search titles in `agents/knowledge/business/library.index.json` (`templates`), then read the
   item from `<fn>/templates.json`. Say which one and why it fits the step.
2. **List the fields**: each `fields[]` entry has a `key` and the original placeholder `label` (often Italian, e.g.
   `INSERIRE NOME AZIENDA`). For each, say where the value comes from:
   - the request or the owner,
   - the company sample data (`apps/web/src/lib/business.ts`: branches, contracts, people as roles) — say "sample",
   - a calculator result (`ops-calculator`),
   - or **missing**. Ask for missing values; never invent names, tax codes, IBANs, addresses or amounts.
3. **Write the draft** from `blocks` in order, replacing placeholders, to
   `agents/out/<your-id>/<template-id>-<yyyy-mm-dd>.md`. Keep the template's language (`lang`): an Italian legal
   document stays Italian. Mark every unfilled field as `[[MISSING: label]]`.
4. **Head the draft** with: template id and source, process code and step it serves, date, and for tax, legal, HR or
   payroll documents: `Draft — verify / review with counsel before use.`
5. **Report** the path, the missing fields, and what the owner must do with it (sign, send, file). You never sign,
   send or file.

Drafts can hold real company data, so `agents/out/` is git-ignored: never move a filled draft into the repository.
Personal data about real people (employees, clients) is entered by the owner in the draft only, never kept in memory.
