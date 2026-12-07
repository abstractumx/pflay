---
name: docs-drift-per-implementation
description: Docs that implementations keep forgetting: CHANGELOG line, CLAUDE.md counts and "not built" lines, status-and-roadmap rows, the iOS paragraph in CLAUDE.md, charter and guardrail rows after an ADR
metadata:
  type: project
---

Recurring misses on review (AE-009, AE-014, AE-029, Dec 2026), each a docs finding under `docs/README.md`:
- `docs/CHANGELOG.md` gets no line even when four developer docs changed.
- Counts and "not built yet" lines go stale: backend test count in `CLAUDE.md`, `docs/developers/README.md` and
  `status-and-roadmap.md`; the "Not built yet" paragraph; `CLAUDE.md` § Planned next.
- New routes and screens miss their row in the `status-and-roadmap.md` tables and in the `CLAUDE.md` SubNav list.
- iOS work updates `ios-build-guide.md` and the folder READMEs but not the `CLAUDE.md` § iOS Architecture paragraph
  or the iOS paragraph in `status-and-roadmap.md` and `data-model.md`.
- An ADR that widens a rule (server-side data) leaves `agents/CHARTER.md` §3, the `CLAUDE.md` data residency line
  and `pflay-guardrails` row 1 unchanged.
- Skill command paths break after a folder move (relative `cd` lines).

**Why:** the owner counts missing docs as a finding, and stale charter or guardrail rows make later agents flag
legitimate code.

**How to apply:** grep these spots on every review. Several docs carry edits from several items at once, so say which
files would need hunk-by-hunk staging to commit items separately.
