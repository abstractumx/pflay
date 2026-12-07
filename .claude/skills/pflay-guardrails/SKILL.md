---
name: pflay-guardrails
description: The project's non-negotiable product and data rules as a checklist to apply to any change or review — data residency, payments, partner fees, sandbox labelling, emergency line, declared sections, Gaming, Connect, investor figures, status display. Use before finishing any change and when reviewing a diff.
---

# PFLAY guardrails

Run this list against the change (`git diff`, plus new files). A hit is a blocker unless the owner has explicitly
changed the rule in an ADR. Each rule names where it comes from.

| # | Rule | Look for | Source |
| --- | --- | --- | --- |
| 1 | Personal data (timeline, documents, notes, encounters, expenses) stays in the user's CloudKit private DB. Server-side exceptions: bookings with their travellers (hotel bookings keep no guest names), and the identifiers of followed segments (`trip_segments`: no names, seats, prices or notes, no trip table, deleted on request or 12 h after arrival). Incidents and costs store nothing; receipts are never written to disk, DB or logs | new backend tables or fields holding personal data; extra fields on `trip_segments` or a trip table; a receipt persisted, spooled or logged; logging of traveller details | ADR 0002, 0006, 0007, 0018 |
| 2 | Payment never touches PFLAY: checkout is the partner's redirect or deep link | card fields, card numbers, payment SDKs, "pay" forms | CLAUDE.md, ADR 0006 |
| 3 | PFLAY's fee (`fee_rate`, `commission`, `commission_status`) is stored only as a partner postback reports it | any computed or assumed fee | CLAUDE.md · Backend |
| 4 | Sandbox offers (`partner.mock = true`) show the Sandbox badge; the sandbox status feed and sample FX rates carry `provider.mock = true` and are never shown as live; sample data is labelled | a mock presented as live; unlabelled sample figures | CLAUDE.md · Backend, ADR 0018 |
| 5 | The emergency line never dials or opens FaceTime in the demo | `tel:`, `facetime:` links that fire | CLAUDE.md · Web, spec §5.14 |
| 6 | Declared sections (Medical, Kids, Pets, Weapons) store entries only | diagnosis, dose suggestions, weapon instructions | spec §5.13 |
| 7 | Gaming: adults-only per-visit age gate, no bets, no operator links, help line always shown | removed gate, betting, operator URLs | CLAUDE.md · Web |
| 8 | Connect: opt-in, adults-only, no accuracy figure, score explained factor by factor, no other dating app read or merged, no hotel or exact location | "99.9 %", scraping, location leaks | CLAUDE.md · Backend |
| 9 | Art: no listings, no money held, selling only through partner links | marketplace features | CLAUDE.md · Backend |
| 10 | Business knowledge stays in `agents/knowledge`; process steps link only to PFLAY screens | app imports of `agents/`, step `href`s outside the app | ADR 0009 |
| 11 | Times and ETAs come from `apps/web/src/lib/schedule.ts` | typed times in pages | CLAUDE.md · Web |
| 12 | Totals skip `deleted` nodes; prices read through `pricing`, not `rates` | new totals over `nodes` without the filter | CLAUDE.md · Web |
| 13 | Status is never color alone: label and icon | a colored dot as the only signal | design system |
| 14 | Investor figures are never invented: **[To validate]** / **[To complete]** stay until sourced | new numbers in `docs/investors/` | docs/README.md |
| 15 | Licences: the station directory is ODbL; a public derivative is published under ODbL with attribution | redistribution of `stations.json.gz` data | CLAUDE.md · Backend |
| 16 | Secrets never committed (`.env*`, `*.p8`, `*.key`, tokens in code) | keys in diffs | .gitignore |

Report as: rule #, file:line, what breaks it, the fix. "No guardrail hits" only when you checked every row.
