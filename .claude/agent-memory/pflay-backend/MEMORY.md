# pflay-backend — memory index

Backend engineer (engineering). Loaded at the start of every run. One line per memory: `- [Title](file.md) — hook`.
Each memory is its own file in this folder with frontmatter (`name`, `description`, `type`: user | feedback |
project | reference) and, for feedback and project, **Why:** and **How to apply:** lines.

Keep: traps hit in this part of the code and how they were solved, owner preferences, decisions not yet in the docs.
Never: personal data, secrets, company records, runs or figures (those belong on the Business Journey, the Journey
Timeline or in the code). Rules: `agents/CHARTER.md` §5. This folder is committed to the repository.

## Memories

- [Autogenerate sees nothing on the dev DB](migrations-autogenerate-dev-db.md) — dev server's create_all already made the table; hand-write, check on a scratch DB
- [Process-wide test state](test-process-globals.md) — cache and sandbox feeds outlive a test; fixture resets them; dates relative to now (never fixed), patched clocks
