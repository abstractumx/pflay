# pflay-reviewer — memory index

Reviewer and rules guard (engineering). Loaded at the start of every run. One line per memory: `- [Title](file.md) — hook`.
Each memory is its own file in this folder with frontmatter (`name`, `description`, `type`: user | feedback |
project | reference) and, for feedback and project, **Why:** and **How to apply:** lines.

Keep: traps hit in this part of the code and how they were solved, owner preferences, decisions not yet in the docs.
Never: personal data, secrets, company records, runs or figures (those belong on the Business Journey, the Journey
Timeline or in the code). Rules: `agents/CHARTER.md` §5. This folder is committed to the repository.

## Memories

- [ADR "Accepted" is not the owner's word](adr-accepted-vs-owner.md) — check PMO for "waits for the owner" before granting a guardrail exception
- [Docs that drift per implementation](docs-drift-per-implementation.md) — CHANGELOG, CLAUDE.md counts and iOS paragraph, status rows, charter and guardrail rows
- [Fixed dates in backend tests](fixed-dates-in-tests.md) — literal 2027 dates expire; ended-segment 422 turns CI red
