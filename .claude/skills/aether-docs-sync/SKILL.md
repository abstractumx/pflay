---
name: aether-docs-sync
description: Keep docs/ and CLAUDE.md true in the same change as the code — which doc a change must update (status and roadmap, ADR + architecture, whitepaper, data model, iOS guide), the CHANGELOG line and the "Last reviewed" date. Use at the end of every change that alters what is built, the architecture, scope or the agents.
---

# Docs in sync

The rules are `docs/README.md` § Keeping it current. Apply them to the change you just made:

| The change… | Update |
| --- | --- |
| adds, removes or changes a route, screen, backend domain, phase or agent | `docs/developers/status-and-roadmap.md` |
| changes architecture, data residency or stack | a new ADR in `docs/adr/` (next free number, template in `docs/adr/README.md`; never edit an accepted ADR — supersede or amend it) + its row in `docs/adr/README.md` + a line in `docs/developers/architecture.md` § Decisions |
| changes a shared type, node field or store call | `docs/developers/data-model.md` |
| changes theme tokens or components | `docs/developers/design-system.md` |
| changes something the iPhone app must mirror | `docs/developers/ios-build-guide.md` (parity checklist) |
| changes scope, phases, metrics or positioning | `docs/investors/whitepaper.md`, and `one-pager.md` if the headline moves |
| changes how to build, run or where things are | `CLAUDE.md`, `docs/developers/README.md`, the root `README.md` |
| changes the agents (roster, roles, skills, memory rules) | `agents/README.md`, `agents/roster.json`, `CLAUDE.md` § AI agents, then `node agents/check.mjs` |

Then, every time:

1. Add one line at the top of the table in `docs/CHANGELOG.md`: `| YYYY-MM-DD | Area · docs | What changed |`.
   Say "Investors unchanged" when you checked and nothing moved.
2. Bump "Last reviewed: YYYY-MM-DD" at the end of each doc you touched or checked.
3. Never invent investor figures: unsourced numbers stay **[To validate]**, founder-only facts **[To complete]**.

Style: plain sentences, present tense, no marketing; paths in backticks; cite spec sections as §n.n. Keep `CLAUDE.md`
for what an agent must know to work in the code, not history.
