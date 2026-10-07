---
name: aether-pmo-update
description: Close out every implementation — move its item on the PMO pipeline board (PMO/pipeline.md), add a status entry (PMO/status-log.md) and commit the change with the PMO update, staging only that change's files, with [AE-###] in the subject. Use at the end of every implementation, after verify and docs-sync, and when asked where the project stands.
---

# PMO update and commit

Run this last, after the matching `aether-verify-*` skill and `aether-docs-sync`. Rules: `PMO/README.md`.

## 1. Find or open the item

- Read `PMO/pipeline.md`. Find the row this change delivers (by area and wording).
- None fits → add one with the next free `AE-###` (highest id on the board + 1; ids are never reused).

## 2. Move it

| Result | Stage |
| --- | --- |
| Checks pass, change complete | `Done` (Done table: id, item, area, commit subject, date) |
| Checks pass, part of a larger item | stays `In progress`, "Last update" says what landed |
| Built, waits on the owner or the reviewer | `Review` |
| Checks fail or something outside the repo is missing | `Blocked`, with the reason and who unblocks it |

Then recount the **Summary** line (count rows per stage), update its date and the "Attention" sentence, bump
"Last reviewed". A Next item that this change unblocks moves up if the agreed order allows it.

## 3. Log it

Add one entry at the top of `PMO/status-log.md` (below the template), in the template's format. Quote failing
output rather than paraphrasing it. Never put personal data, secrets or real company figures in the PMO (charter §3).

## 4. Commit (local only)

The owner gave a standing go-ahead for local commits of finished implementations (2026-10-08). Pushing, force
operations, amending or rewriting history, and commits with failing checks still wait for the owner.

```sh
git status --short                              # see what is in the tree
git diff -- <file>                              # each file you intend to stage
git add <the change's files> PMO/pipeline.md PMO/status-log.md
git commit -m "[AE-###] <imperative subject, ≤ 72 chars>" -m "<what and why>" -m "Co-Authored-By: …"
git log -1 --stat                               # confirm what went in
```

- Stage by path, never `git add -A` / `git add .`: the tree may hold someone else's unfinished work.
- A file that mixes this change with unrelated uncommitted edits → do not commit it partly or wholly on your own;
  log "not committed: <why>" and ask the owner.
- Use the repo-local git identity (`ABX`); never change git config. Add the attribution trailer the session asks for.
- Checks failed → no commit; the log entry says so.

## 5. Report

End with: the item id and stage, the commit hash and subject (or why not committed), and what is next on the board.
